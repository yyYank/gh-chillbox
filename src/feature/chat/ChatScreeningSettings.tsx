import { useState } from "react";
import { SCREENING_WORDS_KEY } from "../../../server/chat/prompt-screening";
import { appStorage } from "../../app-storage";

export function ChatScreeningSettings() {
  const [value, setValue] = useState(() => appStorage.getItem(SCREENING_WORDS_KEY) ?? "");

  return (
    <section className="chat-screening-settings">
      <h3>チャットから取り除く語</h3>
      <p>
        顧客名などを1行に1語ずつ書きます。チャットで質問すると、diff や PR
        本文を含む送信内容の全体から、書いた語を文字どおりに取り除きます。
      </p>
      <textarea
        className="chat-screening-input"
        aria-label="チャットから取り除く語"
        placeholder={"青空商事\nProject Orion"}
        rows={6}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        className="chat-screening-save"
        onClick={() => appStorage.setItem(SCREENING_WORDS_KEY, value)}
      >
        保存
      </button>
    </section>
  );
}
