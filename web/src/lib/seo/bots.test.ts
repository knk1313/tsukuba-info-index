import { describe, expect, it } from "vitest";
import config from "../../../next.config";
import { HTML_LIMITED_BOTS } from "./bots";

const AI_CRAWLERS = [
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; anthropic-ai/1.0)",
  "Mozilla/5.0 (compatible; cohere-ai/1.0)",
  "DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)",
  "Mozilla/5.0 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)",
  "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "MistralAI-User/1.0; +https://docs.mistral.ai/robots",
  "CCBot/2.0 (https://commoncrawl.org/faq/)",
];

const NEXT_DEFAULT_BOTS = [
  "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "Mediapartners-Google",
  "Twitterbot/1.0",
  "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
];

describe("crawlers that read title, description, canonical and robots only in the head get them there", () => {
  it("includes the AI crawlers that read pages for answers and citations", () => {
    for (const ua of AI_CRAWLERS) expect(HTML_LIMITED_BOTS.test(ua), ua).toBe(true);
  });

  it("keeps every crawler that Next.js already treats this way, since setting the option replaces its default list", () => {
    for (const ua of NEXT_DEFAULT_BOTS) expect(HTML_LIMITED_BOTS.test(ua), ua).toBe(true);
  });

  it("includes Googlebot, because Search Console reported no canonical for every page whose metadata was streamed into the body, and Google reads canonical and robots only in the head, accepting that each page is then drawn for Googlebot at request time and not sent from the prerendered copy", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Googlebot-Image/1.0",
      "Mozilla/5.0 (compatible; GoogleOther)",
      "Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)",
    ]) {
      expect(HTML_LIMITED_BOTS.test(ua), ua).toBe(true);
    }
  });

  it("leaves people's browsers on streamed metadata, so the page starts to show without waiting for the title", () => {
    expect(HTML_LIMITED_BOTS.test("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1")).toBe(false);
    expect(HTML_LIMITED_BOTS.test("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36")).toBe(false);
  });

  it("is the list the Next.js config uses", () => {
    expect(config.htmlLimitedBots).toBe(HTML_LIMITED_BOTS);
  });
});
