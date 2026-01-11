/**
 * Reddit Thread to SEO Blog Post Converter
 * 
 * This Actor scrapes Reddit threads and transforms community discussions
 * into SEO-optimized blog posts, FAQ sections, and content outlines using AI.
 * 
 * Community Hook: "Turn community discussions into SEO gold instantly."
 */

import { Actor } from 'apify';
import { scrapeRedditThread } from './reddit-scraper.js';
import { generateContent } from './content-generator.js';
import { validateInput } from './input-validator.js';

// Initialize the Actor
await Actor.init();

const startTime = Date.now();

// Get and validate input
const input = await Actor.getInput();
const validatedInput = validateInput(input);

const {
    redditUrl,
    outputFormat = 'blog_post',
    llmProvider = 'openai',
    openaiApiKey,
    anthropicApiKey,
    geminiApiKey,
    targetKeywords = [],
    blogTone = 'professional',
    targetWordCount = 1200,
    includeSourceAttribution = true,
    maxCommentsToAnalyze = 50,
    minUpvoteThreshold = 5
} = validatedInput;

// Validate API key based on provider
const getApiKey = () => {
    switch (llmProvider) {
        case 'openai': return openaiApiKey;
        case 'anthropic': return anthropicApiKey;
        case 'gemini': return geminiApiKey;
        default: return null;
    }
};

const getProviderName = () => {
    switch (llmProvider) {
        case 'openai': return 'OpenAI';
        case 'anthropic': return 'Anthropic';
        case 'gemini': return 'Google Gemini';
        default: return llmProvider;
    }
};

const apiKey = getApiKey();
if (!apiKey) {
    throw new Error(`${getProviderName()} API key is required when using ${llmProvider} provider.`);
}

console.log('🚀 Starting Reddit Thread to SEO Blog Post Converter');
console.log(`📍 Target URL: ${redditUrl}`);
console.log(`📝 Output Format: ${outputFormat}`);
console.log(`🤖 LLM Provider: ${llmProvider}`);
console.log(`🎯 Target Word Count: ${targetWordCount}`);
console.log(`💬 Max Comments to Analyze: ${maxCommentsToAnalyze}`);

// Create proxy configuration for Reddit scraping - use residential proxies for better success
// Reddit blocks datacenter IPs, so we need residential proxies
let proxyConfiguration = null;
try {
    proxyConfiguration = await Actor.createProxyConfiguration({
        groups: ['RESIDENTIAL'],
        countryCode: 'US'
    });
    console.log('🏠 Using residential proxies for Reddit access');
} catch (proxyError) {
    console.log('⚠️ Residential proxies not available, trying without proxy');
    // Fall back to no proxy if residential not available
}

// Step 1: Scrape the Reddit thread
console.log('\n📥 Step 1: Scraping Reddit thread...');

let scrapedData;
try {
    scrapedData = await scrapeRedditThread({
        redditUrl,
        proxyConfiguration,
        maxCommentsToAnalyze,
        minUpvoteThreshold
    });

    console.log(`✅ Scraped post: "${scrapedData.postTitle}"`);
    console.log(`✅ Subreddit: r/${scrapedData.subreddit}`);
    console.log(`✅ Found ${scrapedData.comments.length} qualifying comments`);
    console.log(`✅ Total upvotes analyzed: ${scrapedData.totalUpvotes}`);
} catch (error) {
    console.error('❌ Error scraping Reddit thread:', error.message);
    throw new Error(`Failed to scrape Reddit thread: ${error.message}`);
}

// Save scraped data to Key-Value Store for reference
await Actor.setValue('scraped_reddit_data', scrapedData);

// Step 2: Generate content using LLM
console.log('\n🧠 Step 2: Generating content with AI...');

const formatsToGenerate = outputFormat === 'all'
    ? ['blog_post', 'faq_section', 'content_outline', 'listicle']
    : [outputFormat];

const generatedResults = [];

for (const format of formatsToGenerate) {
    console.log(`\n📝 Generating ${format.replace('_', ' ')}...`);

    try {
        const result = await generateContent({
            scrapedData,
            format,
            llmProvider,
            apiKey,
            targetKeywords,
            blogTone,
            targetWordCount,
            includeSourceAttribution,
            redditUrl
        });

        // Save each format to Key-Value Store
        await Actor.setValue(format, {
            title: result.title,
            content: result.content,
            metadata: result.metadata
        });

        generatedResults.push(result);

        console.log(`✅ Generated: "${result.title}"`);
        console.log(`   Word count: ${result.wordCount}`);

    } catch (error) {
        console.error(`❌ Error generating ${format}:`, error.message);
        generatedResults.push({
            format,
            error: error.message
        });
    }
}

// Step 3: Push results to dataset
console.log('\n💾 Step 3: Saving results to dataset...');

const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);

for (const result of generatedResults) {
    if (!result.error) {
        await Actor.pushData({
            sourceUrl: redditUrl,
            subreddit: scrapedData.subreddit,
            postTitle: scrapedData.postTitle,
            outputFormat: result.format,
            generatedTitle: result.title,
            wordCount: result.wordCount,
            commentsAnalyzed: scrapedData.comments.length,
            topInsights: result.topInsights || [],
            seoKeywords: result.seoKeywords || targetKeywords,
            generatedContent: result.content,
            contentType: result.format.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()),
            llmProvider: llmProvider,
            processingTime: parseFloat(processingTime),
            timestamp: new Date().toISOString()
        });
    }
}

// Final summary
console.log('\n' + '='.repeat(60));
console.log('🎉 CONTENT GENERATION COMPLETE!');
console.log('='.repeat(60));
console.log(`📊 Source: r/${scrapedData.subreddit}`);
console.log(`💬 Comments analyzed: ${scrapedData.comments.length}`);
console.log(`📝 Formats generated: ${generatedResults.filter(r => !r.error).length}`);
console.log(`⏱️  Total processing time: ${processingTime}s`);
console.log('='.repeat(60));

if (outputFormat === 'blog_post' || outputFormat === 'all') {
    const blogResult = generatedResults.find(r => r.format === 'blog_post');
    if (blogResult && !blogResult.error) {
        console.log('\n📖 GENERATED BLOG POST PREVIEW:');
        console.log('-'.repeat(60));
        console.log(`Title: ${blogResult.title}`);
        console.log('-'.repeat(60));
        console.log(blogResult.content.substring(0, 500) + '...');
        console.log('-'.repeat(60));
    }
}

// Gracefully exit
await Actor.exit();
