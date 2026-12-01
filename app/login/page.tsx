"use client";
import { useState } from "react";

export default function LoginPage() {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (r.ok) window.location.href = "/";
    else setErr("Wrong access code.");
  }
  return (
    <main className="login">
      <form onSubmit={submit} className="card">
        <h1>AutoCare PK · Document Finder</h1>
        <p>Enter the team access code.</p>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Access code" autoFocus />
        <button type="submit">Enter</button>
        {err && <p className="err">{err}</p>}
      </form>
    </main>
  );
}
