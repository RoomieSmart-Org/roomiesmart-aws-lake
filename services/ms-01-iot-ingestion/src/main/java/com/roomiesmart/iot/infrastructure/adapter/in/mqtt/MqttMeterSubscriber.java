package com.roomiesmart.iot.infrastructure.adapter.in.mqtt;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import com.roomiesmart.iot.domain.port.in.IotIngestionUseCase;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "iot.mqtt.enabled", havingValue = "true", matchIfMissing = true)
public class MqttMeterSubscriber {

    private static final Logger log = LoggerFactory.getLogger(MqttMeterSubscriber.class);

    private final IotIngestionUseCase iotIngestionUseCase;
    private final ObjectMapper objectMapper;
    private final String brokerUrl;
    private final String topic;
    private final String clientIdPrefix;
    private final String username;
    private final String password;
    private final long reconnectDelayMs;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private ScheduledExecutorService scheduler;
    private volatile MqttClient mqttClient;

    public MqttMeterSubscriber(
            IotIngestionUseCase iotIngestionUseCase,
            ObjectMapper objectMapper,
            @Value("${iot.mqtt.broker-url:tcp://rabbitmq:1883}") String brokerUrl,
            @Value("${iot.mqtt.topic:roomiesmart/meters/+/reading}") String topic,
            @Value("${iot.mqtt.client-id-prefix:ms-01-iot-ingestion}") String clientIdPrefix,
            @Value("${iot.mqtt.username:}") String username,
            @Value("${iot.mqtt.password:}") String password,
            @Value("${iot.mqtt.reconnect-delay-ms:5000}") long reconnectDelayMs) {
        this.iotIngestionUseCase = iotIngestionUseCase;
        this.objectMapper = objectMapper;
        this.brokerUrl = brokerUrl;
        this.topic = topic;
        this.clientIdPrefix = clientIdPrefix;
        this.username = username;
        this.password = password;
        this.reconnectDelayMs = Math.max(1000L, reconnectDelayMs);
    }

    @PostConstruct
    public void start() {
        if (!running.compareAndSet(false, true)) {
            return;
        }
        this.scheduler = Executors.newSingleThreadScheduledExecutor(runnable -> {
            Thread thread = new Thread(runnable, "mqtt-meter-connector");
            thread.setDaemon(true);
            return thread;
        });
        this.scheduler.execute(this::connectWithRetry);
    }

    private void connectWithRetry() {
        if (!running.get()) {
            return;
        }
        try {
            if (mqttClient == null) {
                String clientId = clientIdPrefix + "-" + UUID.randomUUID().toString().substring(0, 8);
                mqttClient = new MqttClient(brokerUrl, clientId, new MemoryPersistence());
                mqttClient.setCallback(new MqttCallbackExtended() {
                    @Override
                    public void connectComplete(boolean reconnect, String serverURI) {
                        log.info("MQTT conectado a {} (reconnect={}), suscribiendo a {}", serverURI, reconnect, topic);
                        subscribeQuietly();
                    }

                    @Override
                    public void connectionLost(Throwable cause) {
                        log.warn("Conexion MQTT perdida con {}: {}", brokerUrl,
                                cause != null ? cause.getMessage() : "unknown");
                    }

                    @Override
                    public void messageArrived(String incomingTopic, MqttMessage message) {
                        String payload = new String(message.getPayload(), StandardCharsets.UTF_8);
                        try {
                            processMqttPayload(incomingTopic, payload);
                        } catch (Exception ex) {
                            log.warn("Error procesando payload MQTT en topico {}: {}", incomingTopic, ex.getMessage());
                        }
                    }

                    @Override
                    public void deliveryComplete(IMqttDeliveryToken token) {
                        // Subscriber only
                    }
                });
            }

            if (!mqttClient.isConnected()) {
                MqttConnectOptions options = new MqttConnectOptions();
                options.setAutomaticReconnect(true);
                options.setCleanSession(true);
                options.setConnectionTimeout(5);
                options.setKeepAliveInterval(30);
                if (username != null && !username.isBlank()) {
                    options.setUserName(username);
                    options.setPassword(password != null ? password.toCharArray() : new char[0]);
                }
                mqttClient.connect(options);
                subscribeQuietly();
            }
        } catch (Exception ex) {
            log.warn("No se pudo conectar al broker MQTT {} ({}). Reintentando en {} ms.",
                    brokerUrl, ex.getMessage(), reconnectDelayMs);
            if (running.get() && scheduler != null && !scheduler.isShutdown()) {
                scheduler.schedule(this::connectWithRetry, reconnectDelayMs, TimeUnit.MILLISECONDS);
            }
        }
    }

    private void subscribeQuietly() {
        try {
            if (mqttClient != null && mqttClient.isConnected()) {
                mqttClient.subscribe(topic, 1);
            }
        } catch (MqttException ex) {
            log.warn("Error suscribiendo al topico MQTT {}: {}", topic, ex.getMessage());
        }
    }

    public MeterReading processMqttPayload(String incomingTopic, String payload) {
        try {
            JsonNode root = objectMapper.readTree(payload);
            UUID propertyId = UUID.fromString(requireText(root, "propertyId"));
            String deviceId = root.hasNonNull("deviceId") && !root.get("deviceId").asText().isBlank()
                    ? root.get("deviceId").asText().trim()
                    : extractDeviceFromTopic(incomingTopic);
            MeterType meterType = MeterType.valueOf(requireText(root, "meterType").trim().toUpperCase(Locale.ROOT));
            BigDecimal value = root.hasNonNull("value")
                    ? root.get("value").decimalValue()
                    : null;
            if (value == null) {
                throw new IllegalArgumentException("value es obligatorio en payload MQTT.");
            }
            String unit = root.hasNonNull("unit") ? root.get("unit").asText() : null;
            Instant recordedAt = root.hasNonNull("recordedAt") && !root.get("recordedAt").asText().isBlank()
                    ? Instant.parse(root.get("recordedAt").asText())
                    : Instant.now();

            return iotIngestionUseCase.ingestReading(new IotIngestionUseCase.IngestReadingCommand(
                    propertyId,
                    deviceId,
                    meterType,
                    value,
                    unit,
                    recordedAt
            ));
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Payload MQTT invalido: " + ex.getMessage(), ex);
        }
    }

    private String requireText(JsonNode root, String field) {
        if (!root.hasNonNull(field) || root.get(field).asText().isBlank()) {
            throw new IllegalArgumentException(field + " es obligatorio en payload MQTT.");
        }
        return root.get(field).asText().trim();
    }

    private String extractDeviceFromTopic(String incomingTopic) {
        if (incomingTopic != null) {
            String[] segments = incomingTopic.split("/");
            if (segments.length >= 3 && !segments[2].isBlank()) {
                return segments[2];
            }
        }
        return "mqtt-device-unknown";
    }

    @PreDestroy
    public void stop() {
        running.set(false);
        if (scheduler != null) {
            scheduler.shutdownNow();
        }
        if (mqttClient != null) {
            try {
                if (mqttClient.isConnected()) {
                    mqttClient.disconnectForcibly(1000);
                }
                mqttClient.close();
            } catch (Exception ex) {
                log.debug("Error cerrando cliente MQTT: {}", ex.getMessage());
            }
        }
    }
}
