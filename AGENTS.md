# AGENTS.md - AI Agent Instructions

## What is this Actor?

The **Reddit Thread to SEO Blog Post Converter** is an AI-powered content repurposing tool that:
1. Scrapes Reddit threads to extract valuable community discussions
2. Analyzes top-voted comments and identifies key insights
3. Uses LLMs (OpenAI/Anthropic/Gemini) to generate SEO-optimized content
4. Outputs professional blog posts, FAQs, outlines, and listicles

## Actor Architecture

```text
.actor/
├── actor.json           # Actor config: name, version, runtime settings
├── input_schema.json    # Input validation & Console form definition
├── dataset_schema.json  # Dataset schema with multiple views
└── output_schema.json   # Output access templates
src/
├── main.js              # Entry point: orchestrates scraping + generation
├── reddit-scraper.js    # Reddit JSON API scraper with comment parsing
├── content-generator.js # LLM integration (OpenAI/Anthropic/Gemini) for content
└── input-validator.js   # Input validation and sanitization
Dockerfile               # Container image (Node.js 22)
README.md                # User documentation
AGENTS.md                # This file - AI agent instructions
```

## Key Files Description

### src/main.js
- Entry point that initializes Actor and coordinates workflow
- Validates input, calls scraper, invokes content generator
- Saves results to Dataset and Key-Value Store

### src/reddit-scraper.js
- Uses Reddit's JSON API (/.json endpoint) for reliable scraping
- Extracts post content, comments sorted by score
- Identifies questions and key themes for content generation
- Respects upvote thresholds and comment limits

### src/content-generator.js
- Integrates with OpenAI GPT-4, Anthropic Claude, and Google Gemini APIs
- Contains format-specific prompts for each content type
- Handles context preparation and response parsing
- Extracts SEO keywords from generated content

### src/input-validator.js
- Validates Reddit URL format and normalizes URLs
- Checks API keys based on selected provider
- Sanitizes all input parameters with sensible defaults

## Development Commands

```bash
# Install dependencies
npm install

# Run locally (requires INPUT.json in storage/key_value_stores/default/)
apify run

# Login to Apify platform
apify login

# Deploy to Apify platform
apify push
```

## Input Requirements

Required:
- `redditUrl`: Valid Reddit thread URL

Conditional:
- `openaiApiKey`: Required if llmProvider = "openai"
- `anthropicApiKey`: Required if llmProvider = "anthropic"
- `geminiApiKey`: Required if llmProvider = "gemini"

## Output Structure

### Dataset Fields
- `sourceUrl`, `subreddit`, `postTitle`: Source information
- `generatedTitle`, `generatedContent`: AI-generated content
- `wordCount`, `commentsAnalyzed`: Metrics
- `topInsights`, `seoKeywords`: Extracted data
- `contentType`, `llmProvider`, `processingTime`: Metadata

### Key-Value Store Keys
- `scraped_reddit_data`: Raw scraped thread data
- `blog_post`: Generated blog post content
- `faq_section`: Generated FAQ content
- `content_outline`: Generated outline
- `listicle`: Generated listicle

## Do's and Don'ts

### Do
- Use CheerioCrawler for Reddit's JSON endpoint (fast, no JS needed)
- Validate input early and fail with clear error messages
- Sort comments by score to prioritize valuable content
- Include proper error handling for API failures
- Log progress for debugging and user feedback
- Respect Reddit's rate limiting

### Don't
- Don't scrape Reddit HTML directly (JSON API is more reliable)
- Don't hardcode API keys (use input schema with isSecret)
- Don't copy Reddit comments verbatim (synthesize with AI)
- Don't skip input validation
- Don't make excessive Reddit requests

## Extending the Actor

### Adding New Output Formats
1. Add format to `input_schema.json` enum
2. Create prompt template in `content-generator.js` `generatePrompt()`
3. Update format handling in `main.js`

### Supporting New LLM Providers
1. Add provider to `input_schema.json` enum
2. Install SDK via `package.json`
3. Add API call function in `content-generator.js`
4. Update provider selection logic

### Adding Hacker News Support
1. Create `hackernews-scraper.js` using Algolia API
2. Update input schema with source selector
3. Modify `main.js` to route based on source
