import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { ExternalServiceNotConfiguredError } from '../utils/errors.js';

let geminiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new ExternalServiceNotConfiguredError('Google Gemini API', ['GEMINI_API_KEY']);
  }

  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }

  return geminiClient;
}
