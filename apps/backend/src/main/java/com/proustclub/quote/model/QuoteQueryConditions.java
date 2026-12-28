package com.proustclub.quote.model;

import com.proustclub.common.LikePatterns;
import org.jooq.Condition;
import com.proustclub.jooq.library.tables.QuoteSelections;
import org.jooq.impl.DSL;

import java.util.Set;
import java.util.UUID;

import static com.proustclub.jooq.corpus.Tables.PARAGRAPHS;
import static com.proustclub.jooq.library.Tables.QUOTE_SELECTION_TAGS;

public final class QuoteQueryConditions {

    private QuoteQueryConditions() {}

    // Shared by paginated quote queries and the unpaginated timeline query.
    public static Condition forUser(QuoteSelections quoteSelections, UUID userId, Set<UUID> tagIds, String q, Integer volumeId, Integer partId) {
        Condition condition = quoteSelections.USER_ID.eq(userId);

        if (tagIds != null && !tagIds.isEmpty()) {
            condition = condition.and(quoteSelections.ID.in(
                    DSL.select(QUOTE_SELECTION_TAGS.QUOTE_SELECTION_ID)
                            .from(QUOTE_SELECTION_TAGS)
                            .where(QUOTE_SELECTION_TAGS.TAG_ID.in(tagIds))
                            .groupBy(QUOTE_SELECTION_TAGS.QUOTE_SELECTION_ID)
                            .having(DSL.countDistinct(QUOTE_SELECTION_TAGS.TAG_ID).eq(tagIds.size()))
            ));
        }

        if (q != null) {
            String pattern = "%" + LikePatterns.escape(q) + "%";
            condition = condition.and(quoteSelections.SELECTED_TEXT.likeIgnoreCase(pattern, '\\'));
        }

        if (volumeId != null) {
            condition = condition.and(quoteSelections.PARAGRAPH_ID.in(
                    DSL.select(PARAGRAPHS.ID)
                            .from(PARAGRAPHS)
                            .where(PARAGRAPHS.VOLUME_ID.eq(volumeId))
            ));
        }

        if (partId != null) {
            condition = condition.and(quoteSelections.PARAGRAPH_ID.in(
                    DSL.select(PARAGRAPHS.ID)
                            .from(PARAGRAPHS)
                            .where(PARAGRAPHS.PART_ID.eq(partId))
            ));
        }

        return condition;
    }
}
