package com.proustclub.quote;

import com.proustclub.quote.model.QuoteListEntry;
import com.proustclub.quote.model.QuoteSelection;
import com.proustclub.quote.model.QuoteTag;
import com.proustclub.quote.model.TimelineEntry;
import com.proustclub.quote.repository.QuoteRepository;
import com.proustclub.quote.repository.QuoteTagRepository;
import com.proustclub.quote.repository.QuoteTimelineRepository;
import com.proustclub.tag.model.TagData;
import com.proustclub.tag.TagRepository;
import com.proustclub.common.ParagraphExceptions;
import com.proustclub.quote.dto.CreateQuoteSelectionRequest;
import com.proustclub.quote.dto.QuoteLocationResponse;
import com.proustclub.quote.dto.QuoteSelectionListItemResponse;
import com.proustclub.quote.dto.QuoteSelectionListResponse;
import com.proustclub.quote.dto.QuoteSelectionResponse;
import com.proustclub.tag.dto.TagResponse;
import com.proustclub.quote.dto.TimelineQuote;
import com.proustclub.quote.dto.TimelineResponse;
import com.proustclub.volume.VolumeService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class QuoteService {

    private final QuoteRepository quoteRepository;
    private final QuoteTimelineRepository timelineRepository;
    private final VolumeService volumeService;
    private final QuoteTagRepository quoteTagRepository;
    private final TagRepository tagRepository;

    public QuoteService(
            QuoteRepository quoteRepository,
            QuoteTimelineRepository timelineRepository,
            VolumeService volumeService,
            QuoteTagRepository quoteTagRepository,
            TagRepository tagRepository
    ) {
        this.quoteRepository = quoteRepository;
        this.timelineRepository = timelineRepository;
        this.volumeService = volumeService;
        this.quoteTagRepository = quoteTagRepository;
        this.tagRepository = tagRepository;
    }

    @Transactional
    public QuoteSelectionResponse create(UUID userId, CreateQuoteSelectionRequest request) {
        int requestedTagCount = (request.tagNames() == null ? 0 : request.tagNames().size())
                + (request.newTagName() == null ? 0 : 1);
        if (requestedTagCount > CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE) {
            throw ApiException.tooManyTagsInRequest();
        }

        var paragraphText = quoteRepository.findParagraphText(request.paragraphId())
                .orElseThrow(ParagraphExceptions::notFound);

        validateSelection(paragraphText, request.startOffset(), request.endOffset(), request.selectedText());

        var quote = quoteRepository.insert(
                userId, request.paragraphId(), request.startOffset(), request.endOffset(), request.selectedText());

        attachTags(userId, quote, request);

        return toResponse(quote, tagsFor(quote.id()));
    }

    private void attachTags(UUID userId, QuoteSelection quote, CreateQuoteSelectionRequest request) {
        var tagNames = request.tagNames() == null ? List.<String>of() : request.tagNames();
        for (String tagName : tagNames) {
            UUID tagId = tagRepository.upsertByName(userId, tagName);
            quoteTagRepository.addForOwner(userId, quote.id(), tagId);
        }

        if (request.newTagName() == null) return;
        String trimmedName = request.newTagName().trim();
        if (trimmedName.isEmpty()) throw ApiException.tagNameBlank();
        UUID tagId = tagRepository.insertIfAbsent(userId, trimmedName, null)
                .map(TagData::id)
                .orElseThrow(ApiException::tagAlreadyExists);
        quoteTagRepository.addForOwner(userId, quote.id(), tagId);
    }

    @Transactional(readOnly = true)
    public QuoteSelectionListResponse list(UUID userId, Set<UUID> tagIds, String q, Integer volumeId, Integer partId, int page, int size) {
        String normalizedQ = blankToNull(q);
        var quotes = quoteRepository.findByUserId(userId, tagIds, normalizedQ, volumeId, partId, page, size);
        long total = quoteRepository.countByUserId(userId, tagIds, normalizedQ, volumeId, partId);

        var quoteIds = quotes.stream().map(entry -> entry.quote().id()).toList();
        var tagsByQuoteId = quoteTagRepository.findByQuoteIds(quoteIds);

        var results = quotes.stream()
                .map(entry -> toListItemResponse(
                        entry, toTagResponses(tagsByQuoteId.getOrDefault(entry.quote().id(), List.of()))))
                .toList();

        return new QuoteSelectionListResponse(results, total, page, size);
    }

    @Transactional(readOnly = true)
    public TimelineResponse getTimeline(UUID userId, Set<UUID> tagIds, String q) {
        var entries = timelineRepository.findByUserId(userId, tagIds, blankToNull(q));
        var quoteIds = entries.stream().map(TimelineEntry::id).toList();
        var tagsByQuoteId = quoteTagRepository.findByQuoteIds(quoteIds);

        var quotes = entries.stream()
                .map(entry -> new TimelineQuote(
                        entry.id(), entry.paragraphId(), entry.pageNumber(), entry.volumeId(),
                        entry.selectedText(), entry.comment(),
                        toTagResponses(tagsByQuoteId.getOrDefault(entry.id(), List.of())), entry.createdAt()
                ))
                .toList();

        return new TimelineResponse(volumeService.list(), quotes);
    }

    @Transactional
    public QuoteSelectionResponse updateComment(UUID userId, UUID quoteId, String rawComment) {
        String comment = blankToNull(rawComment);
        var quote = quoteRepository.updateCommentForOwner(userId, quoteId, comment)
                .orElseThrow(ApiException::quoteNotFound);

        return toResponse(quote, tagsFor(quoteId));
    }

    @Transactional
    public void delete(UUID userId, UUID quoteId) {
        if (!quoteRepository.deleteByIdAndUserId(quoteId, userId)) {
            throw ApiException.quoteNotFound();
        }
    }

    @Transactional
    public QuoteSelectionResponse addTag(UUID userId, UUID quoteId, String tagName) {
        var quote = quoteRepository.findByIdAndUserId(quoteId, userId).orElseThrow(ApiException::quoteNotFound);

        if (quoteTagRepository.countForQuote(quoteId) >= CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE) {
            var existingTagId = tagRepository.findIdByUserIdAndNormalizedName(userId, tagName.trim());
            if (existingTagId.isPresent() && quoteTagRepository.hasForOwner(userId, quoteId, existingTagId.get())) {
                return toResponse(quote, tagsFor(quoteId));
            }
            throw ApiException.quoteTagLimitReached();
        }

        UUID tagId = tagRepository.upsertByName(userId, tagName);
        quoteTagRepository.addForOwner(userId, quoteId, tagId);

        return toResponse(quote, tagsFor(quoteId));
    }

    @Transactional
    public void removeTag(UUID userId, UUID quoteId, UUID tagId) {
        if (quoteTagRepository.removeForOwner(userId, quoteId, tagId) == 0) {
            throw ApiException.tagNotFound();
        }
    }

    private List<TagResponse> tagsFor(UUID quoteId) {
        return toTagResponses(quoteTagRepository.findByQuoteIds(List.of(quoteId)).getOrDefault(quoteId, List.of()));
    }

    private static List<TagResponse> toTagResponses(List<QuoteTag> tags) {
        return tags.stream()
                .map(tag -> new TagResponse(tag.id(), tag.name(), tag.colorIndex()))
                .toList();
    }

    // Blank (empty/whitespace-only) means "absent" — NULL, not an empty string. Used both to clear
    // a comment and to normalize the `q` search filter to "no filter".
    private static String blankToNull(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static void validateSelection(String paragraphText, int startOffset, int endOffset, String selectedText) {
        if (startOffset < 0 || endOffset > paragraphText.length() || startOffset >= endOffset
                || !paragraphText.substring(startOffset, endOffset).equals(selectedText)) {
            throw ApiException.selectionMismatch();
        }
    }

    private static QuoteSelectionResponse toResponse(QuoteSelection quote, List<TagResponse> tags) {
        return new QuoteSelectionResponse(
                quote.id(), quote.paragraphId(), quote.startOffset(), quote.endOffset(),
                quote.selectedText(), quote.comment(), tags, quote.createdAt()
        );
    }

    private static QuoteSelectionListItemResponse toListItemResponse(QuoteListEntry entry, List<TagResponse> tags) {
        QuoteSelection quote = entry.quote();
        return new QuoteSelectionListItemResponse(
                quote.id(), quote.paragraphId(), quote.startOffset(), quote.endOffset(),
                quote.selectedText(), quote.comment(), tags, quote.createdAt(),
                new QuoteLocationResponse(entry.volumeId(), entry.pageNumber(), entry.volume(), entry.part())
        );
    }
}
