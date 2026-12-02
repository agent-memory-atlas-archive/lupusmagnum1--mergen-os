@echo off
rem Mergen Voice: yerel Kokoro ses sunucusu (yalniz 127.0.0.1:8769). Bulut/edge-tts yedegi yoktur.
rem Model, config\kokoro-manifest.json ile dogrulanmadan yuklenmez. Zamanlanmis gorev olusturmaz; elle baslatilir.
cd /d "%~dp0"
rem skills klasoru proje klasorunun yaninda (..\skills); MERGEN_SKILLS ile degistirilebilir
if not defined MERGEN_SKILLS set "MERGEN_SKILLS=%~dp0..\skills"
set "KOKORO_DIR=%MERGEN_SKILLS%\studio\kokoro"
"%MERGEN_SKILLS%\studio\.venv\Scripts\python.exe" -u studio\voice.py serve >> logs\voice.log 2>&1
