/**
 * Reddit Thread Scraper
 * 
 * Scrapes Reddit threads using the JSON API endpoint for reliable data extraction.
 * Focuses on getting the post content and top-voted comments.
 */

import { gotScraping } from 'got-scraping';

/**
 * Converts a Reddit URL to its JSON API endpoint
 * @param {string} url - Reddit thread URL
 * @returns {string} - JSON API URL
 */
function getRedditJsonUrl(url) {
    // Clean the URL and add .json suffix
    let cleanUrl = url.replace(/\/$/, ''); // Remove trailing slash

    // Handle different Reddit URL formats
    if (cleanUrl.includes('?')) {
        cleanUrl = cleanUrl.split('?')[0];
    }

    // Add .json if not already present
    if (!cleanUrl.endsWith('.json')) {
        cleanUrl += '.json';
    }

    return cleanUrl;
}

/**
 * Extract subreddit name from URL
 * @param {string} url - Reddit URL
 * @returns {string} - Subreddit name
 */
function extractSubreddit(url) {
    const match = url.match(/\/r\/([^\/]+)/);
    return match ? match[1] : 'unknown';
}

/**
 * Parse Reddit JSON response to extract post and comments
 * @param {Object} jsonData - Raw Reddit JSON response
 * @param {Object} options - Parsing options
 * @returns {Object} - Structured data
 */
function parseRedditData(jsonData, options) {
    const { maxCommentsToAnalyze, minUpvoteThreshold } = options;

    // Reddit returns an array: [post_data, comments_data]
    const postData = jsonData[0]?.data?.children?.[0]?.data || {};
    const commentsData = jsonData[1]?.data?.children || [];

    // Extract post information
    const post = {
        title: postData.title || '',
        selftext: postData.selftext || '',
        author: postData.author || '[deleted]',
        score: postData.score || 0,
        upvoteRatio: postData.upvote_ratio || 0,
        numComments: postData.num_comments || 0,
        created: postData.created_utc ? new Date(postData.created_utc * 1000).toISOString() : null,
        permalink: postData.permalink || '',
        subreddit: postData.subreddit || ''
    };

    // Recursively extract comments
    const comments = [];

    function extractComments(commentList, depth = 0) {
        for (const item of commentList) {
            if (item.kind !== 't1') continue; // Skip non-comment items

            const comment = item.data;

            // Skip deleted/removed comments
            if (comment.body === '[deleted]' || comment.body === '[removed]') continue;

            // Apply upvote threshold
            const score = comment.score || 0;
            if (score < minUpvoteThreshold) continue;

            comments.push({
                body: comment.body || '',
                author: comment.author || '[deleted]',
                score: score,
                depth: depth,
                created: comment.created_utc ? new Date(comment.created_utc * 1000).toISOString() : null,
                id: comment.id || '',
                isOP: comment.is_submitter || false
            });

            // Process nested replies
            if (comment.replies && comment.replies.data && comment.replies.data.children) {
                extractComments(comment.replies.data.children, depth + 1);
            }
        }
    }

    extractComments(commentsData);

    // Sort by score (upvotes) and limit
    comments.sort((a, b) => b.score - a.score);
    const topComments = comments.slice(0, maxCommentsToAnalyze);

    return {
        post,
        comments: topComments,
        totalComments: comments.length
    };
}

/**
 * Fetch Reddit data with retries and multiple strategies
 * @param {string} jsonUrl - Reddit JSON URL
 * @param {string|null} proxyUrl - Proxy URL if available
 * @returns {Object} - Parsed JSON response
 */
async function fetchRedditData(jsonUrl, proxyUrl) {
    const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ];

    const strategies = [
        { useProxy: true, userAgentIndex: 0 },
        { useProxy: true, userAgentIndex: 1 },
        { useProxy: false, userAgentIndex: 0 },
        { useProxy: false, userAgentIndex: 2 }
    ];

    let lastError = null;

    for (const strategy of strategies) {
        const requestOptions = {
            url: jsonUrl,
            headers: {
                'User-Agent': userAgents[strategy.userAgentIndex],
                'Accept': 'application/json, text/plain, */*',
                'Accept-Language': 'en-US,en;q=0.9',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'Sec-Fetch-Dest': 'empty',
                'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Site': 'same-origin'
            },
            timeout: {
                request: 30000
            },
            retry: {
                limit: 2,
                methods: ['GET'],
                statusCodes: [408, 429, 500, 502, 503, 504]
            },
            followRedirect: true,
            throwHttpErrors: false
        };

        // Add proxy if strategy calls for it and proxy is available
        if (strategy.useProxy && proxyUrl) {
            requestOptions.proxyUrl = proxyUrl;
            console.log(`🔄 Trying with proxy...`);
        } else {
            console.log(`🔄 Trying direct connection...`);
        }

        try {
            const response = await gotScraping(requestOptions);

            // Check for HTTP errors
            if (response.statusCode !== 200) {
                console.log(`⚠️ Got status ${response.statusCode}, trying next strategy...`);
                lastError = new Error(`HTTP ${response.statusCode}`);
                continue;
            }

            // Try to parse response body
            let jsonData;
            const body = response.body;

            // Check if response is a string (might need parsing)
            if (typeof body === 'string') {
                // Check if it looks like HTML (error page)
                if (body.trim().startsWith('<') || body.includes('<!DOCTYPE')) {
                    console.log(`⚠️ Got HTML response instead of JSON, trying next strategy...`);
                    lastError = new Error('Received HTML instead of JSON');
                    continue;
                }

                try {
                    jsonData = JSON.parse(body);
                } catch (parseError) {
                    console.log(`⚠️ Failed to parse JSON, trying next strategy...`);
                    lastError = new Error('Invalid JSON response');
                    continue;
                }
            } else {
                jsonData = body;
            }

            // Validate the JSON structure
            if (!Array.isArray(jsonData)) {
                // Check if it's an error response
                if (jsonData && jsonData.error) {
                    console.log(`⚠️ Reddit returned error: ${jsonData.error}, trying next strategy...`);
                    lastError = new Error(`Reddit error: ${jsonData.error}`);
                    continue;
                }
                console.log(`⚠️ Invalid response structure, trying next strategy...`);
                lastError = new Error('Response is not an array');
                continue;
            }

            if (jsonData.length < 2) {
                console.log(`⚠️ Incomplete response data, trying next strategy...`);
                lastError = new Error('Response array too short');
                continue;
            }

            // Verify we have actual post data
            const postTitle = jsonData[0]?.data?.children?.[0]?.data?.title;
            if (!postTitle) {
                console.log(`⚠️ No post title found, trying next strategy...`);
                lastError = new Error('No post data in response');
                continue;
            }

            // Success!
            console.log(`✅ Successfully fetched Reddit data`);
            return jsonData;

        } catch (error) {
            console.log(`⚠️ Request failed: ${error.message}, trying next strategy...`);
            lastError = error;
            continue;
        }
    }

    // All strategies failed
    throw lastError || new Error('All fetch strategies failed');
}

/**
 * Main function to scrape a Reddit thread
 * @param {Object} options - Scraping options
 * @returns {Object} - Scraped and structured data
 */
export async function scrapeRedditThread(options) {
    const { redditUrl, proxyConfiguration, maxCommentsToAnalyze, minUpvoteThreshold } = options;

    const jsonUrl = getRedditJsonUrl(redditUrl);
    const subreddit = extractSubreddit(redditUrl);

    console.log(`🔗 Fetching JSON from: ${jsonUrl}`);

    // Get proxy URL from Apify configuration
    let proxyUrl = null;
    if (proxyConfiguration) {
        proxyUrl = await proxyConfiguration.newUrl();
        console.log(`🔒 Using Apify proxy`);
    }

    // Fetch Reddit data with retry logic
    const jsonData = await fetchRedditData(jsonUrl, proxyUrl);

    const parsed = parseRedditData(jsonData, {
        maxCommentsToAnalyze,
        minUpvoteThreshold
    });

    let scrapedResult = {
        success: true,
        url: redditUrl,
        subreddit: subreddit,
        postTitle: parsed.post.title,
        postContent: parsed.post.selftext,
        postAuthor: parsed.post.author,
        postScore: parsed.post.score,
        postUpvoteRatio: parsed.post.upvoteRatio,
        totalCommentsOnPost: parsed.post.numComments,
        postCreated: parsed.post.created,
        comments: parsed.comments,
        totalUpvotes: parsed.comments.reduce((sum, c) => sum + c.score, 0),
        scrapedAt: new Date().toISOString()
    };

    console.log(`✅ Successfully scraped: ${parsed.post.title}`);

    // Enhance comments with analysis metadata
    scrapedResult.comments = scrapedResult.comments.map((comment, index) => ({
        ...comment,
        rank: index + 1,
        isTopComment: index < 5,
        contentLength: comment.body.length,
        hasQuestion: /\?/.test(comment.body),
        hasList: /^[\s]*[-*•\d+\.]/m.test(comment.body),
        hasCode: /`[^`]+`|```[\s\S]*?```/.test(comment.body)
    }));

    // Extract potential questions from the thread (for FAQ generation)
    scrapedResult.extractedQuestions = extractQuestions(scrapedResult);

    // Identify key themes/topics
    scrapedResult.keyThemes = identifyKeyThemes(scrapedResult);

    return scrapedResult;
}

/**
 * Extract questions from the thread for FAQ generation
 * @param {Object} data - Scraped Reddit data
 * @returns {Array} - List of questions
 */
function extractQuestions(data) {
    const questions = [];

    // Check post title for question
    if (data.postTitle.includes('?')) {
        questions.push({
            text: data.postTitle,
            type: 'post_title',
            score: data.postScore
        });
    }

    // Check post content for questions
    if (data.postContent) {
        const postQuestions = data.postContent.match(/[^.!?\n]*\?/g) || [];
        postQuestions.forEach(q => {
            questions.push({
                text: q.trim(),
                type: 'post_content',
                score: data.postScore
            });
        });
    }

    // Check comments for questions
    for (const comment of data.comments) {
        if (comment.hasQuestion) {
            const commentQuestions = comment.body.match(/[^.!?\n]*\?/g) || [];
            commentQuestions.forEach(q => {
                if (q.trim().length > 20) { // Filter out very short questions
                    questions.push({
                        text: q.trim(),
                        type: 'comment',
                        score: comment.score,
                        author: comment.author
                    });
                }
            });
        }
    }

    // Sort by score and deduplicate
    const uniqueQuestions = [];
    const seen = new Set();

    questions.sort((a, b) => b.score - a.score);

    for (const q of questions) {
        const normalized = q.text.toLowerCase().trim();
        if (!seen.has(normalized) && normalized.length > 10) {
            seen.add(normalized);
            uniqueQuestions.push(q);
        }
    }

    return uniqueQuestions.slice(0, 15); // Return top 15 questions
}

/**
 * Identify key themes from the scraped content
 * @param {Object} data - Scraped Reddit data
 * @returns {Array} - Key themes
 */
function identifyKeyThemes(data) {
    // Combine all text
    const allText = [
        data.postTitle,
        data.postContent,
        ...data.comments.map(c => c.body)
    ].join(' ').toLowerCase();

    // Simple word frequency analysis (excluding common words)
    const stopWords = new Set([
        'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
        'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
        'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
        'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare', 'ought',
        'used', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her',
        'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that',
        'these', 'those', 'what', 'which', 'who', 'whom', 'whose', 'when', 'where',
        'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more', 'most',
        'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
        'so', 'than', 'too', 'very', 'just', 'also', 'now', 'here', 'there',
        'if', 'then', 'else', 'about', 'into', 'through', 'during', 'before',
        'after', 'above', 'below', 'between', 'under', 'again', 'further',
        'once', 'any', 'get', 'got', 'like', 'really', 'think', 'know', 'want',
        'going', 'make', 'made', 'people', 'thing', 'things', 'way', 'even'
    ]);

    // Tokenize and count
    const words = allText.match(/\b[a-z]{4,}\b/g) || [];
    const wordCount = {};

    for (const word of words) {
        if (!stopWords.has(word)) {
            wordCount[word] = (wordCount[word] || 0) + 1;
        }
    }

    // Sort by frequency
    const sortedWords = Object.entries(wordCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20);

    return sortedWords.map(([word, count]) => ({
        word,
        frequency: count
    }));
}

export default { scrapeRedditThread };
