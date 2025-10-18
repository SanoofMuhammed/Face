
import { GoogleGenAI, Type } from "@google/genai";
import { DetectionResponse } from '../types';

const BBOX_COLORS = [
  '#FF5733', '#33FF57', '#3357FF', '#FF33A1', '#A133FF',
  '#33FFA1', '#FFC300', '#C70039', '#900C3F', '#581845'
];

export function getBoundingBoxColor(index: number): string {
  return BBOX_COLORS[index % BBOX_COLORS.length];
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

const detectionSchema = {
  type: Type.OBJECT,
  properties: {
    people: {
      type: Type.ARRAY,
      description: "An array of all people detected in the image.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            description: "A unique identifier for the person, e.g., 'person 1'."
          },
          box: {
            type: Type.ARRAY,
            description: "Bounding box coordinates [xmin, ymin, xmax, ymax] as percentages.",
            items: {
              type: Type.NUMBER
            }
          }
        },
        required: ["id", "box"]
      }
    }
  },
  required: ["people"]
};

const PROMPT = `Analyze the image to detect all people. For each person, provide a unique label (e.g., "person 1", "person 2") and their bounding box.
The bounding box must be an array of four numbers [xmin, ymin, xmax, ymax], representing percentages of the image dimensions (0.0 to 1.0).
Respond with a JSON object that adheres to the provided schema. If no people are found, return an empty 'people' array.`;

export async function detectPeople(base64Image: string): Promise<DetectionResponse> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          { text: PROMPT },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Image,
            },
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: detectionSchema,
      },
    });

    const jsonString = response.text.trim();
    const result = JSON.parse(jsonString);

    // Validate the response structure
    if (result && Array.isArray(result.people)) {
      return result as DetectionResponse;
    } else {
      console.warn("Received malformed data from API:", result);
      return { people: [] };
    }
  } catch (error) {
    console.error("Error detecting people:", error);
    // Return a default response on error to prevent crashes
    return { people: [] };
  }
}
