package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.media.ComposedSchema;
import io.swagger.v3.oas.models.media.JsonSchema;
import io.swagger.v3.oas.models.media.Schema;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.stereotype.Component;

import java.lang.reflect.RecordComponent;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

@Component
class JobOpenApi implements OpenApiCustomizer {

    // Jackson includes null fields. OpenAPI 3.1 needs explicit null alternatives, including for references.
    @Override
    public void customise(OpenAPI api) {
        var schemas = api.getComponents().getSchemas();
        for (var type : List.of(JobOverview.class, JobExecutionView.class, JobExecutionPage.class,
                HistoryRetentionView.class, TokenCounts.class, NotificationCounts.class)) {
            Schema<?> schema = schemas.get(type.getSimpleName());
            schema.setRequired(Arrays.stream(type.getRecordComponents()).map(RecordComponent::getName).toList());
        }
        allowNull(schemas.get("HistoryRetentionView"), "oldestClosedAt");
        allowNull(schemas.get("JobOverview"), "nextScheduledAt", "lastExecution", "lastSuccessfulExecution");
        allowNull(schemas.get("JobExecutionView"), "finishedAt", "interruptionDetectedAt", "durationMs",
                "result", "errorCode");
    }

    private void allowNull(Schema<?> schema, String... names) {
        for (String name : names) {
            var property = schema.getProperties().get(name);
            var nullable = new ComposedSchema();
            nullable.setDescription(property.getDescription());
            nullable.addOneOfItem(property);
            nullable.addOneOfItem(new JsonSchema().types(Set.of("null")));
            schema.getProperties().put(name, nullable);
        }
    }
}
