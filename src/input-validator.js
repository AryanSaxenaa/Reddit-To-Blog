/**
 * Input Validator
 * 
 * Validates and sanitizes user input for the Reddit to SEO Blog Post Converter
 */

/**
 * Validate Reddit URL format
 * @param {string} url - URL to validate
 * @returns {boolean} - Whether URL is valid
 */
function isValidRedditUrl(url) {
    if (!url || typeof url !== 'string') return false;

    // Supported Reddit URL patterns
    const patterns = [
        /^https?:\/\/(www\.)?(old\.)?reddit\.com\/r\/\w+\/comments\/\w+/i,
        /^https?:\/\/redd\.it\/\w+/i,
        /^https?:\/\/(www\.)?reddit\.com\/comments\/\w+/i
    ];

    return patterns.some(pattern => pattern.test(url));
}

/**
 * Normalize Reddit URL
 * @param {string} url - URL to normalize
 * @returns {string} - Normalized URL
 */
function normalizeRedditUrl(url) {
    // Convert mobile URLs to desktop
    url = url.replace(/m\.reddit\.com/i, 'www.reddit.com');

    // Convert old.reddit to www.reddit
    url = url.replace(/old\.reddit\.com/i, 'www.reddit.com');

    // Convert redd.it short URLs (note: these need special handling)
    if (url.includes('redd.it')) {
        console.warn('⚠️ Short redd.it URLs may require redirect handling');
    }

    // Remove query parameters except essential ones
    const urlObj = new URL(url);
    urlObj.search = '';

    // Remove trailing slashes for consistency
    let normalized = urlObj.toString();
    normalized = normalized.replace(/\/+$/, '');

    return normalized;
}

/**
 * Validate the full input object
 * @param {Object} input - Raw input from Actor
 * @returns {Object} - Validated and sanitized input
 */
export function validateInput(input) {
    if (!input) {
        throw new Error('Input is required. Please provide at least a Reddit URL.');
    }

    // Validate required fields
    if (!input.redditUrl) {
        throw new Error('Reddit URL is required. Please provide a valid Reddit thread URL.');
    }

    if (!isValidRedditUrl(input.redditUrl)) {
        throw new Error(
            `Invalid Reddit URL format: "${input.redditUrl}". ` +
            'Please provide a URL in the format: https://www.reddit.com/r/subreddit/comments/id/title'
        );
    }

    // Normalize the Reddit URL
    const normalizedUrl = normalizeRedditUrl(input.redditUrl);

    // Validate output format
    const validFormats = ['blog_post', 'faq_section', 'content_outline', 'listicle', 'all'];
    const outputFormat = input.outputFormat || 'blog_post';
    if (!validFormats.includes(outputFormat)) {
        throw new Error(
            `Invalid output format: "${outputFormat}". ` +
            `Valid options are: ${validFormats.join(', ')}`
        );
    }

    // Validate LLM provider
    const validProviders = ['openai', 'anthropic', 'gemini'];
    const llmProvider = input.llmProvider || 'openai';
    if (!validProviders.includes(llmProvider)) {
        throw new Error(
            `Invalid LLM provider: "${llmProvider}". ` +
            `Valid options are: ${validProviders.join(', ')}`
        );
    }

    // Validate API keys based on provider
    if (llmProvider === 'openai' && !input.openaiApiKey) {
        throw new Error(
            'OpenAI API key is required when using the OpenAI provider. ' +
            'Please provide your API key in the input.'
        );
    }

    if (llmProvider === 'anthropic' && !input.anthropicApiKey) {
        throw new Error(
            'Anthropic API key is required when using the Anthropic provider. ' +
            'Please provide your API key in the input.'
        );
    }

    if (llmProvider === 'gemini' && !input.geminiApiKey) {
        throw new Error(
            'Google Gemini API key is required when using the Gemini provider. ' +
            'Get your API key from Google AI Studio: https://aistudio.google.com/app/apikey'
        );
    }

    // Validate blog tone
    const validTones = ['professional', 'casual', 'authoritative', 'friendly', 'technical'];
    const blogTone = input.blogTone || 'professional';
    if (!validTones.includes(blogTone)) {
        throw new Error(
            `Invalid blog tone: "${blogTone}". ` +
            `Valid options are: ${validTones.join(', ')}`
        );
    }

    // Validate numeric inputs
    const targetWordCount = parseInt(input.targetWordCount) || 1200;
    if (targetWordCount < 500 || targetWordCount > 3000) {
        console.warn(`⚠️ Target word count ${targetWordCount} adjusted to be within 500-3000 range`);
    }

    const maxCommentsToAnalyze = parseInt(input.maxCommentsToAnalyze) || 50;
    if (maxCommentsToAnalyze < 10 || maxCommentsToAnalyze > 200) {
        console.warn(`⚠️ Max comments ${maxCommentsToAnalyze} adjusted to be within 10-200 range`);
    }

    const minUpvoteThreshold = parseInt(input.minUpvoteThreshold) || 5;
    if (minUpvoteThreshold < 0 || minUpvoteThreshold > 100) {
        console.warn(`⚠️ Upvote threshold ${minUpvoteThreshold} adjusted to be within 0-100 range`);
    }

    // Validate and clean keywords array
    let targetKeywords = input.targetKeywords || [];
    if (typeof targetKeywords === 'string') {
        targetKeywords = targetKeywords.split(',').map(k => k.trim()).filter(k => k);
    }
    if (!Array.isArray(targetKeywords)) {
        targetKeywords = [];
    }
    targetKeywords = targetKeywords.slice(0, 10); // Limit to 10 keywords

    // Return validated input
    return {
        redditUrl: normalizedUrl,
        outputFormat,
        llmProvider,
        openaiApiKey: input.openaiApiKey || '',
        anthropicApiKey: input.anthropicApiKey || '',
        geminiApiKey: input.geminiApiKey || '',
        targetKeywords,
        blogTone,
        targetWordCount: Math.min(3000, Math.max(500, targetWordCount)),
        includeSourceAttribution: input.includeSourceAttribution !== false,
        maxCommentsToAnalyze: Math.min(200, Math.max(10, maxCommentsToAnalyze)),
        minUpvoteThreshold: Math.min(100, Math.max(0, minUpvoteThreshold))
    };
}

export default { validateInput };
