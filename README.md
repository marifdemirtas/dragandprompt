# Drag & Prompt: Creating Contextual Computing Tutorials with Instructor-Controlled LLM Generation


# Usage Tutorial
Tutorial for Illinois courses using the system: https://docs.google.com/document/d/1tlnAzVulGBpAKMjf2AMA6FJFRXTfSZI4o0zqNCman30/edit?usp=sharing 

# Running Locally

### Setting up LLM Access
For LLM features, you should have a local model running on your network. You can use Ollama (the system looks for the model ‘qwen3.5‘). See [https://ollama.com/](https://ollama.com/) for installation steps.

On Unix machines, you can start Ollama with the following command so that you can access its model endpoints from your application:

```bash
OLLAMA_ORIGINS="http://localhost:3000" ollama serve
```

### Starting the Application
In a terminal, download all dependencies:
```bash
npm install
```

And run the application:

```bash
npm run start
```

The application will be available at http://localhost:3000

# Editing the PrairieLearn output

If you need to edit the PrairieLearn output format, see src/utils/plConverter.js, which contains the code for parsing the data representation used in this tool to PL files.