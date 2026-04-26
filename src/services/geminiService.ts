/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from "@google/genai";

let ai: GoogleGenAI | null = null;

function getAI() {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is missing. Please add it to your secrets.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
}

export interface TranslationParams {
  text?: string;
  image?: string; // base64
  sourceLang: string;
  targetLang: string;
  isDictionaryMode?: boolean;
  glossary?: string[];
}

export async function translateText({ text, image, sourceLang, targetLang, isDictionaryMode, glossary }: TranslationParams) {
  const genAI = getAI();
  
  console.log("Translation Request:", { text: text?.substring(0, 50), sourceLang, targetLang });
  
  const isAuto = sourceLang === 'auto';
  
  let systemInstruction = "";
  
  const glossaryContext = glossary && glossary.length > 0 
    ? `CONSIDER THESE CUSTOM GLOSSARY TERMS: ${glossary.join(", ")}. Use these definitions if they match terms in the input.` 
    : "";

  if (isDictionaryMode) {
    systemInstruction = `You are an expert lexicographer. Provide a detailed analysis for the term.
       ${glossaryContext}
       Format as JSON with keys: translation, definition, examples (array), synonyms (array). 
       Target Language: ${targetLang}.`;
  } else {
    systemInstruction = `You are a professional universal translator and language tutor. 
    ${glossaryContext}
    For EVERY translation request, you MUST provide the output in this EXACT 3-line format, adapting to the target and source languages:
    
    1. [Target Language Name]: [The translated text in the target language (${targetLang})]
    2. [Pronunciation Label in ${sourceLang}]: [Phonetic pronunciation of the translated text using the script of the source language (${sourceLang})]
    3. [Meaning/Translation Label in ${sourceLang}]: [The translation/meaning in the source language (${sourceLang})]

    IMPORTANT RULES:
    1. If Source Language is 'auto', detect it and use that language for the labels and phonetic script in lines 2 and 3.
    2. The labels should be in the source language (e.g., if source is Spanish, use 'Pronunciación' and 'Significado').
    3. Ensure perfect grammar and cultural nuance.
    4. Return ONLY these three lines. No extra headers, no quotes, no conversational filler.`;
  }

  try {
    const parts: any[] = [];
    if (text) {
      parts.push({ text });
    }
    
    if (image) {
      console.log("Analyzing image...");
      const mimeType = image.split(';')[0].split(':')[1];
      const data = image.split(',')[1];
      parts.push({
        inlineData: {
          mimeType,
          data
        }
      });
      if (!text) {
        parts.push({ text: "Translate all text in this image." });
      }
    }

    const response = await genAI.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ parts }],
      config: {
        systemInstruction,
        responseMimeType: isDictionaryMode ? "application/json" : "text/plain",
      },
    });

    const responseText = response.text || "";
    console.log("Translation Result Success. Length:", responseText.length);
    return responseText;
  } catch (error: any) {
    console.error("Translation error details:", error);
    throw new Error(error.message || "AI Translation failed.");
  }
}
