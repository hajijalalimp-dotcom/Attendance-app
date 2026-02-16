
import { GoogleGenAI, Type } from "@google/genai";
import { VerificationResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const verifyFaceMatch = async (
  profileBase64: string,
  selfieBase64: string
): Promise<VerificationResult> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          {
            text: "You are a high-security biometric verification system. Compare the reference 'profile photo' with the 'current selfie'. Determine if they are the same person. Be extremely strict. Factors like lighting, glasses, or minor facial hair changes should be handled reasonably, but different skeletal structures or significant features must result in a failure. Respond ONLY in JSON."
          },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: profileBase64.split(",")[1] || profileBase64,
            },
          },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: selfieBase64.split(",")[1] || selfieBase64,
            },
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isMatch: { type: Type.BOOLEAN },
            confidence: { type: Type.NUMBER, description: "Match confidence from 0 to 1" },
            reasoning: { type: Type.STRING },
          },
          required: ["isMatch", "confidence", "reasoning"],
        },
      },
    });

    const result = JSON.parse(response.text || "{}");
    return {
      isMatch: !!result.isMatch,
      confidence: result.confidence ?? 0,
      reasoning: result.reasoning ?? "Unknown error",
    };
  } catch (error) {
    console.error("Gemini Verification Error:", error);
    throw new Error("Failed to verify face with AI.");
  }
};
