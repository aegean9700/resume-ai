import { GoogleGenAI } from "@google/genai";
import { GenerationResult } from '../types';

const getClient = () => {
  // 👇 1. 修改点：直接填入你的 API Key
  const apiKey = "AIzaSyD_O8ISNNrmIuLNNQ5TA2NSYm6YDf0JtgI";
  
  if (!apiKey) {
    throw new Error("API Key not found");
  }
  return new GoogleGenAI({ apiKey });
};

export const generateResume = async (
  referenceFileBase64: string,
  referenceMimeType: string,
  userResumeContent: string, 
  isUserContentFile: boolean = false,
  userContentMimeType?: string,
  hasUserPhoto: boolean = false
): Promise<GenerationResult> => {
  const ai = getClient();
   
  // 👇 2. 修改点：改成你账号支持的最快模型
  const modelId = "gemini-2.0-flash";

  const parts: any[] = [];

  // 1. Add the Visual Reference (The Template)
  parts.push({
    inlineData: {
      data: referenceFileBase64,
      mimeType: referenceMimeType
    }
  });

  // 2. Add the User's Content
  if (isUserContentFile && userContentMimeType) {
    parts.push({
      inlineData: {
        data: userResumeContent,
        mimeType: userContentMimeType
      }
    });
    parts.push({
      text: "The second attachment above is my CURRENT RESUME containing my information."
    });
  } else {
    parts.push({
      text: `Here is my CURRENT RESUME CONTENT extracted as text:\n\n${userResumeContent}`
    });
  }

  // 3. Add the Instruction Prompt
  parts.push({
    text: `
      Role: You are an expert Frontend Engineer and Email HTML Specialist.

      Task: 
      1. Analyze the visual structure of the FIRST attachment (The Reference Template).
      2. Rebuild this exact design using HTML and Tailwind CSS, but populated with the User's Resume Content.
      
      CRITICAL LAYOUT RULES (For MS Word & PDF Compatibility):
      1. USE HTML TABLES: You MUST use HTML <table>, <tr>, and <td> tags for the main structural layout (columns, sidebars). 
         - DO NOT use 'display: flex' or 'grid' for main structure. Word breaks these.
         - Use 'width' attributes on tables and cells (e.g. <table width="100%">).
      
      2. PAGE BREAKS (PDF):
         - Identify logical units (e.g., a single Job Experience block, a Skill category, a Project).
         - Add the class 'break-inside-avoid' to the container <div> or <tr> of these units.
         - Example: <tr class="break-inside-avoid">...job details...</tr>
         - This prevents the PDF generator from slicing a job description in half across two pages.

      3. IMAGES (Word):
         - Always provide explicit 'width' and 'height' attributes for images, even if you have CSS classes.
         - Example: <img src="..." width="120" height="120" class="rounded-full w-[120px] h-[120px]">
         - This prevents Word from blowing up images to their original full resolution.

      4. TEXT WRAPPING:
         - Ensure all text cells have implicit wrapping. avoid 'white-space: nowrap'.
      
      Photo Requirements:
      - The user ${hasUserPhoto ? "HAS" : "HAS NOT"} provided a profile photo.
      - If YES: Include <img src="{{PROFILE_IMAGE}}" alt="Profile" width="100" height="100" class="object-cover rounded-full block" style="width:100px;height:100px;" /> 
      - If NO: Omit the photo element.

      Technical Requirements:
      - Return ONLY the raw HTML string starting with <!DOCTYPE html>.
      - Use Tailwind CSS via CDN.
      - Match colors/fonts exactly.
      
      Output Format (JSON):
      {
        "html": "<!DOCTYPE html>...",
        "tips": ["Tip 1", "Tip 2", "Tip 3"]
      }
    `
  });

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        role: "user",
        parts: parts
      },
      config: {
        responseMimeType: "application/json",
        // 👇 3. 修改点：删除了 thinkingConfig，防止报错
      }
    });

    const text = response.text(); // 注意：新版 SDK 这里可能是方法调用或属性，根据你的 SDK 版本调整，通常 response.text() 或 response.text
    if (!text) throw new Error("No response generated");

    try {
      const parsed = JSON.parse(text);
      return { html: parsed.html, tips: parsed.tips || [] };
    } catch (e) {
      if (text.trim().startsWith("<!DOCTYPE html")) {
         return { html: text, tips: ["Parsed HTML directly."] };
      }
      throw new Error("Failed to parse JSON response.");
    }

  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};