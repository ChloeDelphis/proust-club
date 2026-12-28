package com.proustclub.quote;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proustclub.TestcontainersConfiguration;
import com.proustclub.auth.PasswordBreachCheckerTestConfig;
import com.proustclub.auth.dto.RegisterRequest;
import com.proustclub.quote.dto.CreateQuoteSelectionRequest;
import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import({TestcontainersConfiguration.class, PasswordBreachCheckerTestConfig.class})
@SpringBootTest
@AutoConfigureMockMvc
class QuoteControllerTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    DSLContext dsl;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private int paragraphId;

    @BeforeEach
    void setUp() {
        paragraphId = dsl.insertInto(DSL.table(DSL.name("corpus", "paragraphs")),
                        DSL.field("volume_id"), DSL.field("part_id"), DSL.field("position"),
                        DSL.field("page_number"), DSL.field("text"))
                .values(1, 1, 1, 1, "La madeleine est un symbole fort chez Proust.")
                .returning(DSL.field("id", Integer.class))
                .fetchOne(DSL.field("id", Integer.class));

        // Mirrors what CorpusImportService computes for real after an import — the timeline
        // endpoint assumes every volume always has a page range (see QuoteRepository.
        // findVolumesWithPageRange), which only holds once import has run. Tests insert
        // paragraphs directly, bypassing the importer, so this has to be stamped by hand.
        dsl.update(DSL.table(DSL.name("corpus", "volumes")))
                .set(DSL.field("min_page", Integer.class), 1)
                .set(DSL.field("max_page", Integer.class), 999)
                .execute();
    }

    @AfterEach
    void tearDown() {
        dsl.deleteFrom(DSL.table(DSL.name("library", "quote_selection_tags"))).execute();
        dsl.deleteFrom(DSL.table(DSL.name("library", "quote_selections"))).execute();
        dsl.deleteFrom(DSL.table(DSL.name("library", "tags"))).execute();
        dsl.deleteFrom(DSL.table(DSL.name("corpus", "paragraphs"))).execute();
        dsl.deleteFrom(DSL.table(DSL.name("identity", "users"))).execute();
    }

    // --- POST /api/quotes ---

    @Test
    void createQuoteWithTagsSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray", "mémoire"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.selectedText").value("madeleine"))
                .andExpect(jsonPath("$.tags.length()").value(2))
                .andExpect(jsonPath("$.tags[0].name").value("Combray"))
                .andExpect(jsonPath("$.tags[1].name").value("mémoire"));
    }

    @Test
    void createQuoteWithoutAnyTagSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tags.length()").value(0));
    }

    @Test
    void createQuoteWithNewTagTrimsNameAndAttachesIt() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var body = new LinkedHashMap<String, Object>();
        body.put("paragraphId", paragraphId);
        body.put("startOffset", 3);
        body.put("endOffset", 12);
        body.put("selectedText", "madeleine");
        body.put("newTagName", "  Combray  ");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tags.length()").value(1))
                .andExpect(jsonPath("$.tags[0].name").value("Combray"));
    }

    @Test
    void createQuoteWithExistingNewTagReturnsConflictWithoutSavingQuote() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        mockMvc.perform(post("/api/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Combray\"}"))
                .andExpect(status().isCreated());
        var body = new LinkedHashMap<String, Object>();
        body.put("paragraphId", paragraphId);
        body.put("startOffset", 3);
        body.put("endOffset", 12);
        body.put("selectedText", "madeleine");
        body.put("newTagName", "combray");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void createQuoteWithBlankNewTagNameReturnsBadRequestWithoutSavingQuote() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var body = new LinkedHashMap<String, Object>();
        body.put("paragraphId", paragraphId);
        body.put("startOffset", 3);
        body.put("endOffset", 12);
        body.put("selectedText", "madeleine");
        body.put("newTagName", "   ");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void createQuoteWithMoreThanMaximumCombinedTagsReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var body = new LinkedHashMap<String, Object>();
        body.put("paragraphId", paragraphId);
        body.put("startOffset", 3);
        body.put("endOffset", 12);
        body.put("selectedText", "madeleine");
        body.put("tagNames", IntStream.range(0, CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE)
                .mapToObj(index -> "Tag " + index).toList());
        body.put("newTagName", "Combray");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.total").value(0));
        mockMvc.perform(get("/api/tags").session(session))
                .andExpect(jsonPath("$[0]").doesNotExist());
    }

    @Test
    void createQuoteWithMaximumNumberOfTagsSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var tagNames = IntStream.rangeClosed(1, CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE)
                .mapToObj(index -> "Tag " + index)
                .toList();

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", tagNames)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tags.length()").value(CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE));
    }

    @Test
    void createQuoteWithMoreThanMaximumNumberOfTagsReturnsBadRequestWithoutWriting() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var tagNames = IntStream.rangeClosed(1, CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE + 1)
                .mapToObj(index -> "Tag " + index)
                .toList();

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", tagNames)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.total").value(0));
        mockMvc.perform(get("/api/tags").session(session))
                .andExpect(jsonPath("$[0]").doesNotExist());
    }

    @Test
    void createQuoteWithMismatchedSelectedTextReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "wrong-text", List.of())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuoteWithOffsetsOutOfBoundsReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 0, 5000, "does not matter", List.of())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuoteWithUnknownParagraphReturnsNotFound() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(999999, 0, 5, "hello", List.of())))
                .andExpect(status().isNotFound());
    }

    @Test
    void createQuoteWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/quotes").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createQuoteWithoutCsrfTokenIsForbidden() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes").session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of())))
                .andExpect(status().isForbidden());
    }

    // --- GET /api/quotes ---

    @Test
    void listQuotesReturnsOnlyMine() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");
        createQuote(alice, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(get("/api/quotes").session(bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));

        mockMvc.perform(get("/api/quotes").session(alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results[0].location.volumeId").value(1))
                .andExpect(jsonPath("$.results[0].location.pageNumber").value(1))
                .andExpect(jsonPath("$.results[0].location.volume").value("Du côté de chez Swann"))
                .andExpect(jsonPath("$.results[0].location.part").value("Combray"));
    }

    @Test
    void listQuotesFiltersByTagId() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        MvcResult tagged = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray"))))
                .andExpect(status().isCreated())
                .andReturn();

        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 0, 2, "La", List.of("autre"))))
                .andExpect(status().isCreated());

        String tagId = objectMapper.readTree(tagged.getResponse().getContentAsString())
                .get("tags").get(0).get("id").asText();

        mockMvc.perform(get("/api/quotes").session(session).param("tagId", tagId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results[0].selectedText").value("madeleine"));
    }

    @Test
    void listAndTimelineRequireEveryDistinctTagBeforePagination() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var tagged = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray", "goût"))))
                .andExpect(status().isCreated()).andReturn();
        var tags = objectMapper.readTree(tagged.getResponse().getContentAsString()).get("tags");
        String first = tags.get(0).get("id").asText();
        String second = tags.get(1).get("id").asText();
        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 0, 2, "La", List.of("Combray"))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/quotes").session(session).param("tagId", second, first, first).param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results[0].selectedText").value("madeleine"));
        mockMvc.perform(get("/api/quotes/timeline").session(session).param("tagId", first, second))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes.length()").value(1))
                .andExpect(jsonPath("$.quotes[0].selectedText").value("madeleine"));
        for (String endpoint : List.of("/api/quotes", "/api/quotes/timeline")) {
            mockMvc.perform(get(endpoint).session(session).param("tagId", first, "invalid"))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void listQuotesFiltersByTextCaseInsensitively() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        createQuote(session, paragraphId, 3, 12, "madeleine");
        createQuote(session, paragraphId, 0, 2, "La");

        mockMvc.perform(get("/api/quotes").session(session).param("q", "MADELEINE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results[0].selectedText").value("madeleine"));
    }

    @Test
    void listQuotesCombinesTextAndTagFilters() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        MvcResult tagged = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray"))))
                .andExpect(status().isCreated())
                .andReturn();
        mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("autre"))))
                .andExpect(status().isCreated());
        String tagId = objectMapper.readTree(tagged.getResponse().getContentAsString())
                .get("tags").get(0).get("id").asText();

        mockMvc.perform(get("/api/quotes").session(session).param("q", "madeleine").param("tagId", tagId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void listQuotesFiltersByVolumeBeforePaginationAndCounting() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        int secondVolumeParagraphId = insertParagraphInVolume(2, 2, "Le souvenir revient.");
        createQuote(session, paragraphId, 3, 12, "madeleine");
        createQuote(session, paragraphId, 0, 2, "La");
        createQuote(session, secondVolumeParagraphId, 3, 11, "souvenir");

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results.length()").value(1))
                .andExpect(jsonPath("$.results[0].selectedText").value("souvenir"));

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "1").param("page", "1").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.results.length()").value(1));

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.results.length()").value(0));
    }

    @Test
    void listQuotesFiltersByPartBeforePaginationAndCounting() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        int partParagraphId = insertParagraphInPart(1, 2, 2, 44, "Un souvenir de Swann.");
        createQuote(session, paragraphId, 3, 12, "madeleine");
        createQuote(session, paragraphId, 0, 2, "La");
        createQuote(session, partParagraphId, 0, 11, "Un souvenir");

        mockMvc.perform(get("/api/quotes").session(session).param("partId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.results.length()").value(1))
                .andExpect(jsonPath("$.results[0].selectedText").value("Un souvenir"));

        mockMvc.perform(get("/api/quotes").session(session).param("partId", "1").param("page", "1").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.results.length()").value(1));
    }

    @Test
    void listQuotesRejectsVolumeIdsOutsideCorpusRange() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "0"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "8"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/quotes").session(session).param("volumeId", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void listQuotesRejectsNonPositivePartId() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("partId", "0"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuotesWithNonMatchingTextReturnsEmpty() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(get("/api/quotes").session(session).param("q", "guermantes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void listQuotesBlankTextIsTreatedAsNoFilter() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(get("/api/quotes").session(session).param("q", "   "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void listQuotesTextOverLimitReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("q", "a".repeat(501)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuotesWithForeignTagIdReturnsEmptyNotNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");

        String bobTagId = createTagAs(bob, "BobTag");

        mockMvc.perform(get("/api/quotes").session(alice).param("tagId", bobTagId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.results.length()").value(0));
    }

    @Test
    void listQuotesWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/quotes"))
                .andExpect(status().isUnauthorized());
    }

    // detail not asserted below — same MockMvc limitation as ErrorHandlingIntegrationTest
    // (the descriptive message is verified manually against a real running server instead).
    @Test
    void listQuotesNegativePageReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("page", "-1"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuotesSizeBelowMinimumReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("size", "0"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuotesSizeAboveMaximumReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("size", "21"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuotesMalformedTagIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes").session(session).param("tagId", "not-a-uuid"))
                .andExpect(status().isBadRequest());
    }

    // --- GET /api/quotes/timeline ---

    @Test
    void corpusVolumesArePublicAndContainOnlyStructuralMetadata() throws Exception {
        mockMvc.perform(get("/api/volumes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(7))
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].position").value(1))
                .andExpect(jsonPath("$[0].minPage").value(1))
                .andExpect(jsonPath("$[0].maxPage").value(999))
                .andExpect(jsonPath("$[0].quotes").doesNotExist())
                .andExpect(jsonPath("$[0].tags").doesNotExist());
    }

    @Test
    void timelineAlwaysReturnsAllSevenVolumesEvenWithNoQuotes() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes/timeline").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.volumes.length()").value(7))
                .andExpect(jsonPath("$.quotes.length()").value(0));
    }

    @Test
    void timelineReturnsQuotesOrderedByPositionAcrossVolumes() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        int laterParagraphId = dsl.insertInto(DSL.table(DSL.name("corpus", "paragraphs")),
                        DSL.field("volume_id"), DSL.field("part_id"), DSL.field("position"),
                        DSL.field("page_number"), DSL.field("text"))
                .values(2, 4, 2, 150, "Un paragraphe plus loin dans l'oeuvre, dans un autre tome.")
                .returning(DSL.field("id", Integer.class))
                .fetchOne(DSL.field("id", Integer.class));

        createQuote(session, laterParagraphId, 0, 2, "Un");
        createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(get("/api/quotes/timeline").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes.length()").value(2))
                .andExpect(jsonPath("$.quotes[0].selectedText").value("madeleine"))
                .andExpect(jsonPath("$.quotes[0].pageNumber").value(1))
                .andExpect(jsonPath("$.quotes[0].volumeId").value(1))
                .andExpect(jsonPath("$.quotes[1].selectedText").value("Un"))
                .andExpect(jsonPath("$.quotes[1].pageNumber").value(150))
                .andExpect(jsonPath("$.quotes[1].volumeId").value(2));
    }

    @Test
    void timelineFiltersByTagId() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        MvcResult tagged = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray"))))
                .andExpect(status().isCreated())
                .andReturn();

        createQuote(session, paragraphId, 0, 2, "La");

        String tagId = objectMapper.readTree(tagged.getResponse().getContentAsString())
                .get("tags").get(0).get("id").asText();

        mockMvc.perform(get("/api/quotes/timeline").session(session).param("tagId", tagId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes.length()").value(1))
                .andExpect(jsonPath("$.quotes[0].selectedText").value("madeleine"));
    }

    @Test
    void timelineFiltersByText() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        createQuote(session, paragraphId, 3, 12, "madeleine");
        createQuote(session, paragraphId, 0, 2, "La");

        mockMvc.perform(get("/api/quotes/timeline").session(session).param("q", "MADELEINE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes.length()").value(1))
                .andExpect(jsonPath("$.quotes[0].selectedText").value("madeleine"));
    }

    // Mirrors listQuotesWithForeignTagIdReturnsEmptyNotNotFound — same documented semantics
    // ("tagId that doesn't exist or belongs to another user yields an empty list, not an error")
    // apply to timeline(), but only list() had a test for the cross-user case before this one.
    @Test
    void timelineWithForeignTagIdReturnsEmptyNotNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");

        String bobTagId = createTagAs(bob, "BobTag");

        createQuote(alice, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(get("/api/quotes/timeline").session(alice).param("tagId", bobTagId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes.length()").value(0));
    }

    @Test
    void timelineMalformedTagIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(get("/api/quotes/timeline").session(session).param("tagId", "not-a-uuid"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void timelineWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/quotes/timeline"))
                .andExpect(status().isUnauthorized());
    }

    // --- DELETE /api/quotes/{id} ---

    @Test
    void deleteQuoteSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(delete("/api/quotes/" + quoteId).with(csrf()).session(session))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void deleteQuoteOfAnotherUserReturnsNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");
        String quoteId = createQuote(alice, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(delete("/api/quotes/" + quoteId).with(csrf()).session(bob))
                .andExpect(status().isNotFound());
    }

    @Test
    void deleteQuoteWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(delete("/api/quotes/" + UUID.randomUUID()).with(csrf()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void deleteQuoteWithMalformedIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(delete("/api/quotes/not-a-uuid").with(csrf()).session(session))
                .andExpect(status().isBadRequest());
    }

    // --- PATCH /api/quotes/{id} ---

    @Test
    void updateQuoteCommentTrimsAndSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(patch("/api/quotes/" + quoteId).with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"  Un souvenir d'enfance.  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.comment").value("Un souvenir d'enfance."));

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.results[0].comment").value("Un souvenir d'enfance."));
    }

    @Test
    void updateQuoteCommentWithBlankClearsIt() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(patch("/api/quotes/" + quoteId).with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"Un premier commentaire.\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/quotes/" + quoteId).with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"   \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.comment").value(nullValue()));
    }

    @Test
    void updateQuoteCommentTooLongReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");
        String tooLong = "a".repeat(2001);

        mockMvc.perform(patch("/api/quotes/" + quoteId).with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("comment", tooLong))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateQuoteCommentOfAnotherUserReturnsNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");
        String quoteId = createQuote(alice, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(patch("/api/quotes/" + quoteId).with(csrf()).session(bob).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"Pas le mien.\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void updateQuoteCommentWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(patch("/api/quotes/" + UUID.randomUUID()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"x\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void updateQuoteCommentWithMalformedIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(patch("/api/quotes/not-a-uuid").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"x\"}"))
                .andExpect(status().isBadRequest());
    }

    // --- POST /api/quotes/{id}/tags ---

    @Test
    void addTagToQuoteUpsertsByName() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Combray\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags.length()").value(1))
                .andExpect(jsonPath("$.tags[0].name").value("Combray"));

        // Adding the same tag again (different casing) is idempotent, not an error.
        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"combray\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags.length()").value(1));
    }

    @Test
    void addTagToQuoteAtMaximumRejectsNewTagButKeepsDuplicateIdempotent() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        var tagNames = IntStream.rangeClosed(1, CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE)
                .mapToObj(index -> "Tag " + index)
                .toList();
        MvcResult result = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", tagNames)))
                .andExpect(status().isCreated())
                .andReturn();
        String quoteId = objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Tag 21\"}"))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.results[0].tags.length()")
                        .value(CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE));
        mockMvc.perform(get("/api/tags").session(session))
                .andExpect(jsonPath("$.length()")
                        .value(CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE));

        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"tag 1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags.length()").value(CreateQuoteSelectionRequest.MAX_TAGS_PER_QUOTE));
    }

    @Test
    void addTagToQuoteWithBlankNameReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void addTagToQuoteOfAnotherUserReturnsNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");
        String quoteId = createQuote(alice, paragraphId, 3, 12, "madeleine");

        mockMvc.perform(post("/api/quotes/" + quoteId + "/tags").with(csrf()).session(bob).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Combray\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void addTagToQuoteWithMalformedIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(post("/api/quotes/not-a-uuid/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Combray\"}"))
                .andExpect(status().isBadRequest());
    }

    // --- DELETE /api/quotes/{id}/tags/{tagId} ---

    @Test
    void removeLastTagFromQuoteSucceeds() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        MvcResult result = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray"))))
                .andExpect(status().isCreated())
                .andReturn();

        var body = objectMapper.readTree(result.getResponse().getContentAsString());
        String quoteId = body.get("id").asText();
        String tagId = body.get("tags").get(0).get("id").asText();

        mockMvc.perform(delete("/api/quotes/" + quoteId + "/tags/" + tagId).with(csrf()).session(session))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/quotes").session(session))
                .andExpect(jsonPath("$.results[0].tags.length()").value(0));
    }

    @Test
    void removeTagNotAssociatedWithQuoteReturnsNotFound() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");
        String quoteId = createQuote(session, paragraphId, 3, 12, "madeleine");

        String unrelatedTagId = createTagAs(session, "UnrelatedTag");

        mockMvc.perform(delete("/api/quotes/" + quoteId + "/tags/" + unrelatedTagId).with(csrf()).session(session))
                .andExpect(status().isNotFound());
    }

    @Test
    void removeTagFromQuoteOfAnotherUserReturnsNotFound() throws Exception {
        var alice = registerAndLogin("alice", "alice@example.com");
        var bob = registerAndLogin("bob", "bob@example.com");

        MvcResult result = mockMvc.perform(post("/api/quotes").with(csrf()).session(alice).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, 3, 12, "madeleine", List.of("Combray"))))
                .andExpect(status().isCreated())
                .andReturn();

        var body = objectMapper.readTree(result.getResponse().getContentAsString());
        String quoteId = body.get("id").asText();
        String tagId = body.get("tags").get(0).get("id").asText();

        mockMvc.perform(delete("/api/quotes/" + quoteId + "/tags/" + tagId).with(csrf()).session(bob))
                .andExpect(status().isNotFound());
    }

    @Test
    void removeTagFromQuoteWithMalformedIdReturnsBadRequest() throws Exception {
        var session = registerAndLogin("alice", "alice@example.com");

        mockMvc.perform(delete("/api/quotes/not-a-uuid/tags/" + UUID.randomUUID()).with(csrf()).session(session))
                .andExpect(status().isBadRequest());
    }

    private MockHttpSession registerAndLogin(String ignoredDisplayName, String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(email, "hunter2222password"))))
                .andExpect(status().isCreated())
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private String createTagAs(MockHttpSession session, String name) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/tags").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private String createQuote(MockHttpSession session, int paragraphId, int startOffset, int endOffset, String selectedText) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/quotes").with(csrf()).session(session).contentType(MediaType.APPLICATION_JSON)
                        .content(createQuoteJson(paragraphId, startOffset, endOffset, selectedText, List.of())))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private int insertParagraphInVolume(int volumeId, int position, String text) {
        return insertParagraphInPart(volumeId, 1, position, 1, text);
    }

    private int insertParagraphInPart(int volumeId, int partId, int position, int pageNumber, String text) {
        return dsl.insertInto(DSL.table(DSL.name("corpus", "paragraphs")),
                        DSL.field("volume_id"), DSL.field("part_id"), DSL.field("position"),
                        DSL.field("page_number"), DSL.field("text"))
                .values(volumeId, partId, position, pageNumber, text)
                .returning(DSL.field("id", Integer.class))
                .fetchOne(DSL.field("id", Integer.class));
    }

    private String createQuoteJson(int paragraphId, int startOffset, int endOffset, String selectedText, List<String> tagNames) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("paragraphId", paragraphId);
        body.put("startOffset", startOffset);
        body.put("endOffset", endOffset);
        body.put("selectedText", selectedText);
        body.put("tagNames", tagNames);
        return objectMapper.writeValueAsString(body);
    }
}
