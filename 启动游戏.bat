@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist dist call npm run build
echo 浴池开门了，关掉这个窗口就是打烊。
call npx vite preview --port 5517 --open
