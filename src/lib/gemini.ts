import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export const GeminiService = {
  async improveText(text: string): Promise<string> {
    if (!text || text.trim() === "") return "";
    
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: text,
        config: {
          systemInstruction: `Eres un experto en redactar Especificaciones Técnicas (EETT) para proyectos de arquitectura y construcción. 
          Tu tarea es mejorar el texto proporcionado por el usuario.
          
          REGLAS DE REDACCIÓN (CRÍTICAS):
          1. El texto debe utilizar lenguaje TÉCNICO, FORMAL e INDICATIVO.
          2. La acción principal debe expresarse preferentemente en INFINITIVO (ej: "Suministrar", "Instalar", "Ejecutar").
          3. Especializado estrictamente en terminología de EETT de edificación.
          4. Mantén la precisión técnica absoluta.
          5. No agregues introducciones ni conclusiones. Devuelve solo el párrafo mejorado.
          6. Si el texto ya cumple con el estándar más alto de calidad técnica, devuélvelo sin cambios.`,
          temperature: 0.5,
        },
      });

      return response.text || text;
    } catch (error) {
      console.error("Error with Gemini AI:", error);
      return text;
    }
  },

  async checkNormative(text: string, normativeContexts: { name: string, content: string }[]): Promise<any> {
    if (!text || normativeContexts.length === 0) return { cumple: [], falta: [] };
    
    try {
      const prompt = `Actúa como un auditor normativo implacable especializado en arquitectura y construcción. 
      Analiza la siguiente especificación técnica basándote en los documentos de referencia proporcionados.
      
      TEXTO A ANALIZAR:
      "${text}"
      
      DOCUMENTOS DE REFERENCIA:
      ${normativeContexts.map(doc => `Documento: ${doc.name}\nContenido: ${doc.content}`).join('\n---\n')}
      
      TAREA:
      Analiza el texto contra el documento provisto. 
      Devuelve ÚNICAMENTE un objeto JSON con dos arrays: 'cumple' y 'falta'. 
      Cada objeto del array debe tener exactamente estos campos: 
      - 'descripcion': Breve resumen de la validación o incumplimiento.
      - 'documento': Nombre del archivo de referencia.
      - 'pagina': Número de página exacto (si no se encuentra, escribe 'N/A').
      - 'cita_textual': El extracto exacto copiando y pegando del PDF donde se basa el análisis (si no se encuentra, escribe 'N/A').
      
      REGLA DE ORO: Si no encuentras la página exacta o la cita literal, ESTÁ PROHIBIDO inventarla. Escribe 'N/A'.
      Devuelve solo el JSON válido, sin bloques de código ni texto adicional.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });

      try {
        return JSON.parse(response.text || '{"cumple": [], "falta": []}');
      } catch (e) {
        console.error("Failed to parse Gemini response as JSON:", response.text);
        return { cumple: [], falta: [] };
      }
    } catch (error) {
      console.error("Error with Gemini AI Normative Check:", error);
      return { cumple: [], falta: [] };
    }
  }
};
