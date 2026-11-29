package com.roomiesmart.identity.infrastructure.adapter.out.notification;

import com.roomiesmart.identity.domain.port.out.LoginNotificationPort;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class N8nLoginNotificationAdapter implements LoginNotificationPort {

    private static final Logger log = LoggerFactory.getLogger(N8nLoginNotificationAdapter.class);
    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(3);
    private static final String APP_NAME = "RoomieSmart";

    private final RestClient restClient;
    private final String loginWebhookUrl;

    @Autowired
    public N8nLoginNotificationAdapter(
            @Value("${n8n.webhook.login-url:}") String loginWebhookUrl) {
        this(buildRestClient(), loginWebhookUrl);
    }

    N8nLoginNotificationAdapter(RestClient restClient, String loginWebhookUrl) {
        this.restClient = restClient;
        this.loginWebhookUrl = loginWebhookUrl != null ? loginWebhookUrl.trim() : "";
    }

    @Override
    @Async
    public void notifyLogin(String email, String fullName, String role, Instant loginAt) {
        if (loginWebhookUrl.isBlank()) {
            log.info("Webhook de n8n no configurado (n8n.webhook.login-url vacio); omitiendo alerta de login para {}", email);
            return;
        }

        Map<String, Object> payload = Map.of(
                "email", email != null ? email : "",
                "fullName", fullName != null ? fullName : "",
                "role", role != null ? role : "",
                "loginAt", (loginAt != null ? loginAt : Instant.now()).toString(),
                "app", APP_NAME
        );

        try {
            restClient.post()
                    .uri(loginWebhookUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
            log.debug("Notificacion de login enviada a n8n para {}", email);
        } catch (Exception ex) {
            log.warn("No se pudo enviar notificacion de login a n8n para {} ({}): {}",
                    email, loginWebhookUrl, ex.getMessage());
        }
    }

    private static RestClient buildRestClient() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(HTTP_TIMEOUT);
        requestFactory.setReadTimeout(HTTP_TIMEOUT);
        return RestClient.builder()
                .requestFactory(requestFactory)
                .build();
    }
}
