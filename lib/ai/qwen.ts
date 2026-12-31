/**
 * Our key belongs to the international service. The mainland address
 * (without "-intl") refuses it, which left the results page without an AI
 * summary until December 2026. lib/__tests__/analyze.test.ts fails if a file
 * goes back to its own address.
 */
export const QWEN_CHAT_URL =
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions";
