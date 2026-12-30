# Persona Chat: AI-Powered Chatbot

A chatbot web app built with HTML, CSS, JavaScript, React.js and the Google Gemini API.

## Features

- Streaming responses, shown as they arrive
- Stop button to cancel a reply
- Syntax-highlighted code blocks with a Copy button
- Personas: Helpful assistant, Code mentor, Creative writer, Interview coach and Custom
- Markdown rendering, auto-scroll, mobile layout and dark mode
- Demo mode with a simulated reply when no API key is entered

## Technologies

- React 18 (using `React.createElement`, so no build step)
- highlight.js for code highlighting
- marked and DOMPurify for safe Markdown rendering
- Gemini API (`gemini-3.5-flash-lite`, with `gemini-3.8-flash` as backup)

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and library links |
| `style.css` | Layout and styling |
| `script.js` | React components, API calls and chat logic |

## How to run

1. Put all three files in the same folder.
2. Open `index.html` in a browser (internet connection required).
3. Create a free API key at https://aistudio.google.com/apikey
4. Paste the key into the sidebar and send a message.

Press **Enter** to send and **Shift+Enter** for a new line.

## Notes

- The API key is kept in memory only, so enter it again after refreshing.
- Never commit your API key to GitHub.
- The free tier has request limits, and Google may use its content to improve products.
- For a public deployment, move API calls to a backend server.
