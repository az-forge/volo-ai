# Volo AI 0.3.4

## Highlights

- An MCP server set up from Volo AI's Settings → MCP command now finds the audio.cpp engine bundled with the installed app, so VieNeu no longer fails with "audio.cpp CLI is missing" on macOS, Windows or Linux. The server looks in the standard install locations, then `PATH`; the Linux AppImage has no fixed location, so set `TTS_MCP_AUDIOCPP_PATH` there. When the engine still can't be found, the error now names the path it checked. Update the Python environment that runs `tts mcp` to pick this up.
