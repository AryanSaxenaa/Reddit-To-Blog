/**
 * AI Content Generator
 * 
 * Uses OpenAI, Anthropic, or Google Gemini to generate SEO-optimized content
 * from scraped Reddit data.
 */

import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';

/**
 * Generate content using the specified LLM provider
 * @param {Object} options - Generation options
 * @returns {Object} - Generated content result
 */
export async function generateContent(options) {
    const {
        scrapedData,
        format,
        llmProvider,
        apiKey,
        targetKeywords,
        blogTone,
        targetWordCount,
        includeSourceAttribution,
        redditUrl
    } = options;

    // Prepare the context from scraped data
    const context = prepareContext(scrapedData);

    // Generate the appropriate prompt
    const prompt = generatePrompt({
        context,
        format,
        targetKeywords,
        blogTone,
        targetWordCount,
        includeSourceAttribution,
        redditUrl,
        scrapedData
    });

    // Call the appropriate LLM
    let response;
    if (llmProvider === 'openai') {
        response = await callOpenAI(apiKey, prompt);
    } else if (llmProvider === 'anthropic') {
        response = await callAnthropic(apiKey, prompt);
    } else if (llmProvider === 'gemini') {
        response = await callGemini(apiKey, prompt);
    } else {
        throw new Error(`Unsupported LLM provider: ${llmProvider}`);
    }

    // Parse and structure the response
    return parseResponse(response, format, scrapedData, targetKeywords);
}

/**
 * Prepare context string from scraped Reddit data
 * @param {Object} data - Scraped Reddit data
 * @returns {string} - Formatted context
 */
function prepareContext(data) {
    let context = `# Original Reddit Discussion\n\n`;
    context += `## Subreddit: r/${data.subreddit}\n\n`;
    context += `## Post Title: ${data.postTitle}\n\n`;

    if (data.postContent) {
        context += `## Original Post Content:\n${data.postContent}\n\n`;
    }

    context += `## Post Statistics:\n`;
    context += `- Upvotes: ${data.postScore}\n`;
    context += `- Upvote Ratio: ${(data.postUpvoteRatio * 100).toFixed(1)}%\n`;
    context += `- Total Comments: ${data.totalCommentsOnPost}\n\n`;

    context += `## Top Community Responses (sorted by upvotes):\n\n`;

    // Include top comments
    for (const comment of data.comments.slice(0, 30)) {
        context += `### Comment (${comment.score} upvotes${comment.isOP ? ', by OP' : ''}):\n`;
        context += `${comment.body}\n\n`;
    }

    // Include extracted questions
    if (data.extractedQuestions && data.extractedQuestions.length > 0) {
        context += `## Questions Identified in Discussion:\n`;
        for (const q of data.extractedQuestions.slice(0, 10)) {
            context += `- ${q.text}\n`;
        }
        context += '\n';
    }

    // Include key themes
    if (data.keyThemes && data.keyThemes.length > 0) {
        context += `## Key Themes/Topics Identified:\n`;
        for (const theme of data.keyThemes.slice(0, 10)) {
            context += `- ${theme.word} (mentioned ${theme.frequency} times)\n`;
        }
    }

    return context;
}

/**
 * Generate the appropriate prompt based on format
 * @param {Object} options - Prompt options
 * @returns {string} - Generated prompt
 */
function generatePrompt(options) {
    const {
        context,
        format,
        targetKeywords,
        blogTone,
        targetWordCount,
        includeSourceAttribution,
        redditUrl,
        scrapedData
    } = options;

    const toneDescriptions = {
        professional: 'professional, clear, and authoritative',
        casual: 'casual, conversational, and engaging',
        authoritative: 'authoritative, expert, and definitive',
        friendly: 'friendly, approachable, and warm',
        technical: 'technical, detailed, and precise'
    };

    const toneDescription = toneDescriptions[blogTone] || toneDescriptions.professional;

    let prompt = `You are an expert SEO content writer and content strategist. Your task is to transform a Reddit discussion into high-quality, SEO-optimized content.

## Source Material:
${context}

## Writing Guidelines:
- Tone: ${toneDescription}
- Target word count: approximately ${targetWordCount} words
${targetKeywords.length > 0 ? `- Naturally incorporate these SEO keywords: ${targetKeywords.join(', ')}` : ''}
- Extract the most valuable insights and arguments from the community discussion
- Do NOT copy comments verbatim - synthesize and rephrase the information
- Structure content for maximum readability (use headers, bullet points, short paragraphs)
- Ensure content is original and adds value beyond the source discussion
- Optimize for search engines while maintaining reader engagement

`;

    switch (format) {
        case 'blog_post':
            prompt += `## Task: Generate an SEO-Optimized Blog Post

Create a comprehensive blog post that:
1. Has an attention-grabbing, SEO-friendly title (include primary keyword if possible)
2. Opens with a compelling introduction that hooks the reader
3. Organizes main insights into logical sections with clear H2 headers
4. Includes practical takeaways and actionable advice
5. Ends with a strong conclusion and call-to-action
6. Is well-structured for both readers and search engines

Format your response as:
TITLE: [Your SEO-optimized title]

[Full blog post content in markdown format]

${includeSourceAttribution ? `\nNote: Include a subtle attribution at the end like "This article draws insights from real community discussions on Reddit."` : ''}`;
            break;

        case 'faq_section':
            prompt += `## Task: Generate an FAQ Section

Create a comprehensive FAQ section that:
1. Extracts the most common questions from the discussion (or creates relevant ones based on the topic)
2. Provides thorough, helpful answers based on the community insights
3. Structures Q&As in a logical order (general to specific)
4. Uses natural language that matches search queries
5. Includes 8-12 question-answer pairs

Format your response as:
TITLE: [FAQ Section Title]

## Frequently Asked Questions

### Q: [Question 1]
**A:** [Answer 1]

### Q: [Question 2]
**A:** [Answer 2]

[Continue for all Q&As...]`;
            break;

        case 'content_outline':
            prompt += `## Task: Generate a Detailed Content Outline

Create a comprehensive content outline that:
1. Suggests an SEO-optimized main title
2. Provides a meta description (155 characters max)
3. Lists primary and secondary keywords
4. Outlines the full article structure with:
   - H1, H2, H3 headers
   - Key points to cover under each section
   - Suggested word count per section
5. Identifies opportunities for internal/external links
6. Suggests images or graphics to include

Format your response as:
TITLE: [Suggested Title]

META DESCRIPTION: [155 character description]

KEYWORDS:
- Primary: [keywords]
- Secondary: [keywords]
- Long-tail: [keywords]

OUTLINE:
## H1: [Main Title]
### H2: [Section 1] (~X words)
- Key point 1
- Key point 2
### H2: [Section 2] (~X words)
...

MEDIA SUGGESTIONS:
- [Suggestion 1]
- [Suggestion 2]

LINK OPPORTUNITIES:
- [Opportunity 1]
- [Opportunity 2]`;
            break;

        case 'listicle':
            prompt += `## Task: Generate a Listicle Article

Create an engaging listicle that:
1. Has a compelling numbered title (e.g., "10 Best...", "7 Ways to...")
2. Extracts the top insights as numbered list items
3. Provides detailed explanations for each item
4. Orders items logically (most important first or builds to climax)
5. Includes an engaging introduction and conclusion
6. Is scannable and easy to read

Format your response as:
TITLE: [X] [Topic] [Value Proposition] (e.g., "12 Essential Tips for...")

[Introduction paragraph]

## 1. [First Item Title]
[Detailed explanation - 100-150 words]

## 2. [Second Item Title]
[Detailed explanation - 100-150 words]

[Continue for all items...]

## Conclusion
[Wrap-up with key takeaways]`;
            break;

        default:
            prompt += `## Task: Generate SEO-Optimized Content
            
Create high-quality, SEO-optimized content based on the discussion above. 
Structure it professionally with clear headers and valuable insights.`;
    }

    return prompt;
}

/**
 * Call OpenAI API
 * @param {string} apiKey - OpenAI API key
 * @param {string} prompt - The prompt to send
 * @returns {string} - Generated content
 */
async function callOpenAI(apiKey, prompt) {
    const openai = new OpenAI({ apiKey });

    const response = await openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
            {
                role: 'system',
                content: 'You are an expert SEO content writer who transforms community discussions into high-quality, engaging, and search-optimized content. You always provide complete, well-structured responses.'
            },
            {
                role: 'user',
                content: prompt
            }
        ],
        max_tokens: 4000,
        temperature: 0.7
    });

    return response.choices[0].message.content;
}

/**
 * Call Anthropic API
 * @param {string} apiKey - Anthropic API key
 * @param {string} prompt - The prompt to send
 * @returns {string} - Generated content
 */
async function callAnthropic(apiKey, prompt) {
    const anthropic = new Anthropic({ apiKey });

    const response = await anthropic.messages.create({
        model: 'claude-3-opus-20240229',
        max_tokens: 4000,
        messages: [
            {
                role: 'user',
                content: prompt
            }
        ],
        system: 'You are an expert SEO content writer who transforms community discussions into high-quality, engaging, and search-optimized content. You always provide complete, well-structured responses.'
    });

    return response.content[0].text;
}

/**
 * Call Google Gemini API
 * @param {string} apiKey - Google Gemini API key
 * @param {string} prompt - The prompt to send
 * @returns {string} - Generated content
 */
async function callGemini(apiKey, prompt) {
    const genAI = new GoogleGenerativeAI(apiKey);

    // Use gemini-1.5-flash for better availability, or gemini-pro as fallback
    const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash-exp'
    });

    const systemPrompt = 'You are an expert SEO content writer who transforms community discussions into high-quality, engaging, and search-optimized content. You always provide complete, well-structured responses.';

    const fullPrompt = `${systemPrompt}\n\n${prompt}`;

    const result = await model.generateContent(fullPrompt);
    const response = await result.response;
    return response.text();
}

/**
 * Parse and structure the LLM response
 * @param {string} response - Raw LLM response
 * @param {string} format - Content format
 * @param {Object} scrapedData - Original scraped data
 * @param {Array} targetKeywords - Target SEO keywords
 * @returns {Object} - Structured result
 */
function parseResponse(response, format, scrapedData, targetKeywords) {
    // Extract title from response
    let title = scrapedData.postTitle; // Default to original post title
    let content = response;

    // Try to extract title from response
    const titleMatch = response.match(/^TITLE:\s*(.+)$/m);
    if (titleMatch) {
        title = titleMatch[1].trim();
        content = response.replace(/^TITLE:\s*.+$/m, '').trim();
    }

    // Extract top insights (first few bullet points or numbered items)
    const insightsMatch = content.match(/[-•*]\s*(.+)|^\d+\.\s*(.+)/gm);
    const topInsights = insightsMatch
        ? insightsMatch.slice(0, 5).map(i => i.replace(/^[-•*\d.]\s*/, '').trim())
        : [];

    // Calculate word count
    const wordCount = content.split(/\s+/).filter(w => w.length > 0).length;

    // Extract potential SEO keywords from content
    const seoKeywords = extractSEOKeywords(content, targetKeywords);

    return {
        format,
        title,
        content,
        wordCount,
        topInsights,
        seoKeywords,
        metadata: {
            generatedAt: new Date().toISOString(),
            sourceSubreddit: scrapedData.subreddit,
            sourcePostTitle: scrapedData.postTitle,
            commentsAnalyzed: scrapedData.comments.length
        }
    };
}

/**
 * Extract SEO keywords from generated content
 * @param {string} content - Generated content
 * @param {Array} targetKeywords - Target keywords to look for
 * @returns {Array} - Found and suggested keywords
 */
function extractSEOKeywords(content, targetKeywords) {
    const keywords = new Set(targetKeywords);

    // Extract words from headers (likely important keywords)
    const headerMatches = content.match(/^#{1,3}\s+(.+)$/gm) || [];
    for (const header of headerMatches) {
        const words = header.replace(/^#{1,3}\s+/, '').toLowerCase().split(/\s+/);
        words
            .filter(w => w.length > 4)
            .forEach(w => keywords.add(w));
    }

    // Extract bold/emphasized words
    const boldMatches = content.match(/\*\*([^*]+)\*\*/g) || [];
    for (const bold of boldMatches) {
        const text = bold.replace(/\*\*/g, '').toLowerCase();
        if (text.length > 4 && text.length < 30) {
            keywords.add(text);
        }
    }

    return Array.from(keywords).slice(0, 15);
}

export default { generateContent };
