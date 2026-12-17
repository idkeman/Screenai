const ZAI_MODEL = "glm-4.6v-flash";
const GROQ_MODEL = "qwen/qwen3.8-27b";
const OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const CLOUDFLARE_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {status, headers: {...corsHeaders, "Content-Type": "application/json"}});
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers: corsHeaders});
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.get("accept_cloudflare_terms") !== "cf-agree-7d9a2c61e84b43f0a6d1c8e529b7f304") return jsonResponse({error: "Not found."}, 404);
    try {
      const token = Deno.env.get("CLOUDFLARE_API_TOKEN");
      const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
      if (!token || !accountId) return jsonResponse({error: "Cloudflare credentials are missing from Supabase secrets."}, 500);
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_MODEL}`, {
        method: "POST",
        headers: {"Authorization": `Bearer ${token}`, "Content-Type": "application/json"},
        body: JSON.stringify({prompt: "agree"})
      });
      const result = await response.json();
      return jsonResponse({accepted: response.ok && result.success === true, status: response.status, result});
    } catch (error) {
      return jsonResponse({error: error instanceof Error ? error.message : "Cloudflare agreement request failed."}, 500);
    }
  }
  if (req.method !== "POST") return jsonResponse({error: "Use POST."}, 405);
  try {
    const body = await req.json();
    const image = body.image;
    const images = Array.isArray(body.images) ? body.images.filter((value: unknown): value is string => typeof value === "string").slice(0, 6) : [];
    const primaryImage = image || images[0] || null;
    const prompt = body.prompt;
    const documents = Array.isArray(body.documents) ? body.documents.slice(0, 10).map((doc: {name?: unknown; text?: unknown}, index: number) => ({
      name: typeof doc?.name === "string" ? doc.name.slice(0, 200) : "Document " + (index + 1),
      text: typeof doc?.text === "string" ? doc.text : ""
    })).filter((doc: {name: string; text: string}) => doc.text.trim()) : [];
    const documentText = documents.map((doc: {name: string; text: string}, index: number) => "\n\n===== ATTACHED SOURCE " + (index + 1) + ": " + doc.name + " =====\n" + doc.text).join("").slice(0, 60000);
    const requestPrompt = documentText
      ? "USER QUESTION:\n" + prompt.trim() + "\n\nIMPORTANT: The attached source document text below is evidence. Read it before answering. Use it as the primary source for factual answers, including exact names, lists, dates, and details. Do not guess from the screenshot when the answer is in the document. If the document does not contain an answer, say so clearly. Cite the filename and page/sheet labels when available.\n\n" + documentText
      : prompt.trim();
    const provider = ["zai", "groq", "openrouter", "cohere", "mixlayer", "sensenova", "moondream", "vlmrun", "unorouter", "cloudflare"].includes(body.provider) ? body.provider : "groq";
    if (image != null && (typeof image !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(image))) return jsonResponse({error: "A supported screenshot data URL is required when a screenshot is attached."}, 400);
    if (typeof image === "string" && image.length > 18 * 1024 * 1024) return jsonResponse({error: "Screenshot is too large. Reduce its size."}, 413);
    if (images.some((value: string) => !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(value))) return jsonResponse({error: "An attached image has an unsupported format."}, 400);
    if (images.some((value: string) => value.length > 8 * 1024 * 1024)) return jsonResponse({error: "An attached image is too large after processing."}, 413);
    if (typeof prompt !== "string" || !prompt.trim()) return jsonResponse({error: "A prompt is required."}, 400);

    let apiKey: string | undefined;
    let endpoint: string;
    let model: string;
    let extraHeaders: Record<string, string> = {};
    if (provider === "zai") {
      apiKey = Deno.env.get("ZAI_API_KEY");
      endpoint = "https://api.z.ai/api/paas/v4/chat/completions";
      model = ZAI_MODEL;
    } else if (provider === "groq") {
      apiKey = Deno.env.get("GROQ_API_KEY");
      endpoint = "https://api.groq.com/openai/v1/chat/completions";
      model = GROQ_MODEL;
    } else if (provider === "openrouter") {
      apiKey = Deno.env.get("OPENROUTER_API_KEY");
      endpoint = "https://openrouter.ai/api/v1/chat/completions";
      model = OPENROUTER_MODEL;
      extraHeaders = {"HTTP-Referer": "https://idkeman.github.io/Stocktelligence/", "X-Title": "Stocktelligence Screen AI"};
    } else if (provider === "cohere") {
      apiKey = Deno.env.get("COHERE_API_KEY");
      endpoint = "https://api.cohere.com/v2/chat";
      model = "command-a-vision-07-2025";
      if (!apiKey) return jsonResponse({error: "COHERE_API_KEY is not configured in Supabase secrets."}, 500);
      const content: Array<Record<string, unknown>> = [{type: "text", text: requestPrompt}];
      if (image) content.push({type: "image_url", image_url: {url: image, detail: "high"}});
      for (const attachedImage of images) content.push({type: "image_url", image_url: {url: attachedImage, detail: "high"}});
      const cohereResponse = await fetch(endpoint, {
        method: "POST",
        headers: {"Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json"},
        body: JSON.stringify({
          model,
          messages: [
            {role: "system", content: "You are a source-grounded assistant. When attached source documents are included in the user message, read and use them as the primary evidence before relying on the screenshot. Answer questions using document data, including exact names and lists. Do not substitute guesses from the screenshot for information contained in the document. If the document does not contain the answer, say so clearly. Use the screenshot only as additional context. Never claim to have read content that is not present."},
            {role: "user", content: image ? content : requestPrompt}
          ],
          max_tokens: 1024,
          temperature: 0.6
        })
      });
      if (!cohereResponse.ok) {
        const errorText = await cohereResponse.text();
        console.error("Cohere API error:", errorText);
        return jsonResponse({error: "Cohere rejected the request.", details: errorText.slice(0, 1000), provider}, cohereResponse.status);
      }
      const result = await cohereResponse.json();
      const answer = result.message?.content?.map((part: {type?: string; text?: string}) => part.text || "").join("") || "";
      if (!answer.trim()) return jsonResponse({error: "Cohere returned an empty response.", provider}, 502);
      return jsonResponse({text: answer, provider});
    } else if (provider === "moondream") {
      apiKey = Deno.env.get("MOONDREAM_API_KEY");
      if (!apiKey) return jsonResponse({error: "MOONDREAM_API_KEY is not configured in Supabase secrets."}, 500);
      if (!primaryImage) return jsonResponse({error: "Moondream requires an image; trying the next provider."}, 400);
      const moonResponse = await fetch("https://api.moondream.ai/v1/query", {
        method: "POST",
        headers: {"X-Moondream-Auth": apiKey, "Content-Type": "application/json"},
        body: JSON.stringify({model: "moondream3.1-9B-A2B", image_url: primaryImage, question: requestPrompt})
      });
      if (!moonResponse.ok) {
        const errorText = await moonResponse.text();
        console.error("Moondream API error:", errorText);
        return jsonResponse({error: "Moondream rejected the request.", details: errorText.slice(0, 1000), provider}, moonResponse.status);
      }
      const moonResult = await moonResponse.json();
      const moonAnswer = moonResult.answer || moonResult.response || "";
      if (!String(moonAnswer).trim()) return jsonResponse({error: "Moondream returned an empty response.", provider}, 502);
      return jsonResponse({text: String(moonAnswer), provider});
    } else if (provider === "vlmrun") {
      apiKey = Deno.env.get("VLMRUN_API_KEY");
      endpoint = "https://gateway.vlm.run/openai/chat/completions";
      model = "meta/muse-glimmer-30b";
    } else if (provider === "unorouter") {
      apiKey = Deno.env.get("UNOROUTER_API_KEY");
      endpoint = "https://api.unorouter.com/v1/chat/completions";
      model = "llama-3.2-11b-vision:free";
    } else if (provider === "mixlayer") {
      apiKey = Deno.env.get("MIXLAYER_API_KEY");
      endpoint = "https://mixlayer.ai/v1/chat/completions";
      model = "qwen/qwen3.5-4b-free";
    } else if (provider === "sensenova") {
      apiKey = Deno.env.get("SENSENOVAPIKEY");
      endpoint = "https://token.sensenova.cn/v1/chat/completions";
      model = "sensenova-6.8-flash-lite";
    } else {
      apiKey = Deno.env.get("CLOUDFLARE_API_TOKEN");
      const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
      if (!accountId) return jsonResponse({error: "CLOUDFLARE_ACCOUNT_ID is not configured in Supabase secrets."}, 500);
      if (!apiKey) return jsonResponse({error: "CLOUDFLARE_API_TOKEN is not configured in Supabase secrets."}, 500);
      const cloudImage = primaryImage;
      const imageBase64 = typeof cloudImage === "string" ? cloudImage.slice(cloudImage.indexOf(",") + 1) : null;
      const cloudflareResponse = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_MODEL}`,
        {
          method: "POST",
          headers: {"Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json"},
          body: JSON.stringify({
            messages: [
              {role: "system", content: "You are a source-grounded assistant. When attached source documents are included in the user message, read and use them as the primary evidence before relying on the screenshot. Answer questions using document data, including exact names and lists. Do not substitute guesses from the screenshot for information contained in the document. If the document does not contain the answer, say so clearly. Use the screenshot only as additional context. Never claim to have read content that is not present."},
              {role: "user", content: requestPrompt}
            ],
            ...(imageBase64 ? {image: imageBase64} : {}),
            max_tokens: 1024,
            temperature: 0.6
          })
        }
      );
      if (!cloudflareResponse.ok) {
        const errorText = await cloudflareResponse.text();
        console.error("Cloudflare AI error:", errorText);
        return jsonResponse({error: "Cloudflare rejected the request.", details: errorText.slice(0, 1000), provider}, cloudflareResponse.status);
      }
      const result = await cloudflareResponse.json();
      const answer = result.response ?? result.result?.response ?? result.result ?? result.output_text ?? "";
      return jsonResponse({text: typeof answer === "string" ? answer : JSON.stringify(answer), provider});
    }
    if (!apiKey) return jsonResponse({error: (provider === "sensenova" ? "SENSENOVAPIKEY" : provider.toUpperCase() + "_API_KEY") + " is not configured in Supabase secrets."}, 500);

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {"Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json", ...extraHeaders},
      body: JSON.stringify({
        model,
        messages: [
          {role: "system", content: "You are a source-grounded assistant. When attached source documents are included in the user message, read and use them as the primary evidence before relying on the screenshot. Answer questions using document data, including exact names and lists. Do not substitute guesses from the screenshot for information contained in the document. If the document does not contain the answer, say so clearly. Use the screenshot only as additional context. Never claim to have read content that is not present."},
          {role: "user", content: (image || images.length) ? [{type: "text", text: requestPrompt}, ...(image ? [{type: "image_url", image_url: {url: image}}] : []), ...images.map((url: string) => ({type: "image_url", image_url: {url}}))] : requestPrompt},
        ],
        temperature: 0.6,
        max_tokens: 1024,
        stream: true,
      }),
    });
    if (!upstream.ok) {
      const errorText = await upstream.text();
      console.error(provider + " API error:", errorText);
      return jsonResponse({error: provider + " rejected the request.", details: errorText.slice(0, 1000), provider}, upstream.status);
    }
    return new Response(upstream.body, {status: 200, headers: {...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Screen-AI-Provider": provider}});
  } catch (error) {
    console.error("Screen AI error:", error);
    return jsonResponse({error: error instanceof Error ? error.message : "Unknown server error."}, 500);
  }
});