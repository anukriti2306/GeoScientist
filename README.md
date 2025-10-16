<div align="center">

# ⚡️ MINIPROJECT

🚀 A modular full-stack web app built with **Vite + React + TypeScript**, featuring reusable UI components, and a lightweight **Node.js backend**.

---

### 🏷️ Tech Stack & Tools

![Vite](https://img.shields.io/badge/Vite-563D7C?style=for-the-badge&logo=vite&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)

</div>

---

## 📘 About

This mini project demonstrates a clean and scalable full-stack architecture:

- ⚛️ Frontend powered by Vite + React + TypeScript  
- 🌐 Backend powered by Node.js (Express server)    
- 🎨 Styled with TailwindCSS  
- 🧩 Modular components for dashboard, data panels, and map views

---

## ⚙️ Setup Instructions

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/MINIPROJECT.git
cd MINIPROJECT

# 2. Install dependencies
npm install
# or
yarn

# 3. Setup environment variables
cp .env.example .env

# Fill in your credentials inside .env:
LLM_MODEL:"ollama"
PORT=5173

# 4. Run frontend and backend in separate terminals

# Terminal 1: Start backend
node llm-backend/server.js

# Terminal 2: Start frontend
npm run dev
