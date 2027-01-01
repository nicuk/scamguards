/**
 * Our key belongs to the international service. The mainland address
 * (without "-intl") refuses it, so no file may keep an address of its own
 * (lib/__tests__/ai-use.test.ts).
 */
export const QWEN_CHAT_URL =
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions";
