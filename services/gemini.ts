
import { GoogleGenAI, Type } from "@google/genai";
import { ExtractionResult } from "../types";

export const extractTripInfo = async (base64Image: string): Promise<ExtractionResult> => {
  // CRITICAL: Create a new GoogleGenAI instance right before making an API call 
  // to ensure it uses the most up-to-date API key (from environment or dialog).
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    Analise a imagem deste documento de transporte brasileiro (CT-e, Manifesto ou Controle de Viagem).
    Extraia o número identificador principal da viagem.
    
    PALAVRAS-CHAVE PARA BUSCAR:
    - CONTROLE DE VIAGEM
    - NÚMERO DA VIAGEM
    - VIAGEM Nº
    - VTR Nº
    - MANIFESTO Nº
    - NÚMERO DO CONTROLE

    Retorne APENAS um objeto JSON válido.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: "image/png",
                data: base64Image.split(',')[1],
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tripNumber: { type: Type.STRING, description: "Número identificador da viagem" },
            transportadora: { type: Type.STRING, description: "Empresa de logística" },
            data: { type: Type.STRING, description: "Data da viagem" },
            placa: { type: Type.STRING, description: "Placa do veículo" },
          },
          required: ["tripNumber"],
        },
      },
    });

    const text = response.text;
    if (!text) throw new Error("A IA retornou uma resposta vazia.");
    
    // Tenta parsear o JSON retornado
    return JSON.parse(text) as ExtractionResult;
  } catch (error: any) {
    console.error("Erro no processamento Gemini:", error);
    
    // Lançamos o erro original para que o App.tsx possa identificar problemas de chave
    throw error;
  }
};
