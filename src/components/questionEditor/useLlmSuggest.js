import { useState } from "react";
import { extractJsonFromResponse, parseQuestionResponse } from "../../utils/questionSchema";

const logLLMInteraction = (interaction) => {
  console.group("LLM Interaction Log");
  console.log("Timestamp:", new Date().toISOString());
  console.log("Question Type:", interaction.questionType);

  console.group("Prompt");
  console.log(interaction.prompt);
  console.groupEnd();

  console.group("API Request");
  console.log("Endpoint:", interaction.endpoint);
  console.log("Request Body:", interaction.requestBody);
  console.groupEnd();

  if (interaction.error) {
    console.group("Error");
    console.error("Error Details:", interaction.error);
    console.groupEnd();
  } else {
    console.group("Response");
    console.log("Raw Response:", interaction.rawResponse);
    console.log("Extracted JSON:", interaction.extractedJson);
    console.log("Parsed Response:", interaction.parsedResponse);
    console.groupEnd();
  }

  if (interaction.parsingWarnings?.length) {
    console.group("Parsing Warnings");
    interaction.parsingWarnings.forEach((warning) => console.warn(warning));
    console.groupEnd();
  }

  console.groupEnd();
};

// Shared LLM question-suggestion flow: key handling, request, response
// parsing, and interaction logging. Returns null when no suggestion could be
// produced (the user has already been notified).
const useLlmSuggest = ({ llmKey, changeableAreas, onNotify }) => {
  const [isLoading, setIsLoading] = useState(false);
  const notify = onNotify || ((message) => alert(message));

  const suggest = async ({ type, prompt }) => {
    if (!llmKey) {
      notify("Please set your LLM API key first.");
      return null;
    }
    const [apiKey, targetUri] = llmKey.split("|");
    if (!apiKey || !targetUri) {
      notify("Please provide both the LLM API Key and Target URI in format: 'API_KEY|TARGET_URI'");
      return null;
    }

    const interactionLog = { questionType: type, endpoint: targetUri, prompt };
    setIsLoading(true);

    try {
      const requestBody = {
        model: "qwen3.5",
        stream: false,
        think: false,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7,
      };
      interactionLog.requestBody = requestBody;

      const response = await fetch(targetUri, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      const suggestionText = data.message?.content?.trim();
      interactionLog.rawResponse = { ...data, parsedContent: suggestionText };

      const { result, warnings } = parseQuestionResponse(type, suggestionText, changeableAreas);
      interactionLog.parsedResponse = result;
      interactionLog.parsingWarnings = warnings;
      interactionLog.extractedJson = extractJsonFromResponse(suggestionText).jsonText;

      logLLMInteraction(interactionLog);
      return result;
    } catch (error) {
      interactionLog.error = error;
      logLLMInteraction(interactionLog);
      notify("An error occurred while fetching a suggestion from the LLM.");
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  return { suggest, isLoading };
};

export default useLlmSuggest;
