package com.roomiesmart.identity.infrastructure.adapter.out.notification;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.io.IOException;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class N8nLoginNotificationAdapterTest {

    private static final String WEBHOOK_URL = "http://n8n:5678/webhook/login-alert";

    @Test
    void notifyLoginShouldPostJsonPayloadToWebhook() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        N8nLoginNotificationAdapter adapter = new N8nLoginNotificationAdapter(builder.build(), WEBHOOK_URL);

        Instant loginAt = Instant.parse("2026-11-29T22:00:00Z");

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.email").value("ana@roomiesmart.com"))
                .andExpect(jsonPath("$.fullName").value("Ana Perez"))
                .andExpect(jsonPath("$.role").value("LANDLORD"))
                .andExpect(jsonPath("$.loginAt").value("2026-11-29T22:00:00Z"))
                .andExpect(jsonPath("$.app").value("RoomieSmart"))
                .andRespond(withSuccess());

        assertDoesNotThrow(() -> adapter.notifyLogin("ana@roomiesmart.com", "Ana Perez", "LANDLORD", loginAt));
        server.verify();
    }

    @Test
    void notifyLoginShouldSkipHttpRequestWhenWebhookUrlIsBlank() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        N8nLoginNotificationAdapter adapter = new N8nLoginNotificationAdapter(builder.build(), "   ");

        assertDoesNotThrow(() ->
                adapter.notifyLogin("ana@roomiesmart.com", "Ana Perez", "TENANT", Instant.now()));
        server.verify();
    }

    @Test
    void notifyLoginShouldSwallowHttpErrorsAndNetworkFailures() {
        RestClient.Builder errorBuilder = RestClient.builder();
        MockRestServiceServer errorServer = MockRestServiceServer.bindTo(errorBuilder).build();
        N8nLoginNotificationAdapter errorAdapter = new N8nLoginNotificationAdapter(errorBuilder.build(), WEBHOOK_URL);

        errorServer.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        assertDoesNotThrow(() ->
                errorAdapter.notifyLogin("ana@roomiesmart.com", "Ana Perez", "LANDLORD", Instant.now()));
        errorServer.verify();

        RestClient.Builder ioBuilder = RestClient.builder();
        MockRestServiceServer ioServer = MockRestServiceServer.bindTo(ioBuilder).build();
        N8nLoginNotificationAdapter ioAdapter = new N8nLoginNotificationAdapter(ioBuilder.build(), WEBHOOK_URL);

        ioServer.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(request -> {
                    throw new IOException("Connection refused: n8n is down");
                });

        assertDoesNotThrow(() ->
                ioAdapter.notifyLogin("ana@roomiesmart.com", "Ana Perez", "LANDLORD", Instant.now()));
        ioServer.verify();
    }
}
