const form = document.querySelector("#chat-form");
const questionInput = document.querySelector("#question");
const sendButton = document.querySelector("#send-button");
const messages = document.querySelector("#messages");
const chatArea = document.querySelector(".chat-area");
const welcome = document.querySelector("#welcome");
const clearButton = document.querySelector("#clear-chat");

// Keep recent turns so short follow-ups like "yes" have context.
let conversation = [];

// Convert common LaTeX commands into clean, readable mathematical notation.
const LATEX_SYMBOLS = [
  // Logarithms
  [/\\log_\{?([0-9]+)\}?/g, "log$1"],
  [/\\log\b/g, "log"],
  [/\\ln\b/g, "ln"],

  // Arrows
  [/\\rightarrow\b/g, "→"],
  [/\\to\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\leftrightarrow\b/g, "↔"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\Leftarrow\b/g, "⇐"],
  [/\\Leftrightarrow\b/g, "⇔"],
  [/\\implies\b/g, "⇒"],
  [/\\iff\b/g, "⇔"],
  [/\\mapsto\b/g, "↦"],

  // Comparisons
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\equiv\b/g, "≡"],
  [/\\sim\b/g, "∼"],
  [/\\propto\b/g, "∝"],

  // Mathematical operators
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\mp\b/g, "∓"],

  // Mathematical symbols
  [/\\infty\b/g, "∞"],
  [/\\sum\b/g, "∑"],
  [/\\prod\b/g, "∏"],
  [/\\in\b/g, "∈"],
  [/\\notin\b/g, "∉"],
  [/\\subseteq\b/g, "⊆"],
  [/\\subset\b/g, "⊂"],
  [/\\cup\b/g, "∪"],
  [/\\cap\b/g, "∩"],
  [/\\emptyset\b/g, "∅"],

  // Brackets
  [/\\lfloor\b/g, "⌊"],
  [/\\rfloor\b/g, "⌋"],
  [/\\lceil\b/g, "⌈"],
  [/\\rceil\b/g, "⌉"],

  // Greek letters
  [/\\Theta\b/g, "Θ"],
  [/\\Omega\b/g, "Ω"],
  [/\\Delta\b/g, "Δ"],
  [/\\lambda\b/g, "λ"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\pi\b/g, "π"],
  [/\\sigma\b/g, "σ"],
  [/\\mu\b/g, "μ"],
  [/\\epsilon\b/g, "ε"]
];

// Convert a mathematical fragment into readable plain text.
function cleanMathFragment(formula) {
  let out = String(formula)
    .replace(/\\text\{([^{}]*)\}/g, "$1")
    .replace(/\\mathrm\{([^{}]*)\}/g, "$1")
    .replace(/\\mathbf\{([^{}]*)\}/g, "$1")
    .replace(/\\mathcal\{O\}/g, "O")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;:!]/g, " ");

  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    out = out.replace(pattern, replacement);
  }

  return out
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Normalize mathematical notation and escaped Markdown in ordinary text.
function normalizeProseText(text) {
  let normalized = String(text)
    // Decode common HTML entities.
    .replace(
      /&(?:#x([0-9a-f]+)|#([0-9]+)|(amp|lt|gt|quot|apos|nbsp));/gi,
      (entity, hex, dec, named) => {
        if (hex) return String.fromCodePoint(parseInt(hex, 16));
        if (dec) return String.fromCodePoint(parseInt(dec, 10));

        return (
          {
            amp: "&",
            lt: "<",
            gt: ">",
            quot: '"',
            apos: "'",
            nbsp: " "
          }[named.toLowerCase()] ?? entity
        );
      }
    )

    // Normalize block and inline math delimiters.
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, formula) =>
      cleanMathFragment(formula)
    )
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, formula) =>
      cleanMathFragment(formula)
    )
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, formula) =>
      cleanMathFragment(formula)
    )
    .replace(/\$([^$\n]+)\$/g, (_, formula) =>
      cleanMathFragment(formula)
    );

  // Also normalize LaTeX commands appearing without math delimiters.
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized
    .replace(/\\mathcal\{O\}/g, "O")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")

   // Convert mathematical exponents into readable superscripts.
    .replace(/\^\{([^{}]+)\}|\^([A-Za-z0-9+-]+)/g, (_, braced, plain) => {
      const exponent = braced || plain;

      const superscripts = {
        "0": "⁰",
        "1": "¹",
        "2": "²",
        "3": "³",
        "4": "⁴",
        "5": "⁵",
        "6": "⁶",
        "7": "⁷",
        "8": "⁸",
        "9": "⁹",
        "n": "ⁿ",
        "N": "ᴺ",
        "+": "⁺",
        "-": "⁻"
      };

      return [...exponent]
        .map(char => superscripts[char] || char)
        .join("");
    })

    // Remove unnecessary LaTeX formatting commands.
    .replace(/\\([\\`*_{}\[\]()#+\-.!|>~])/g, "$1")

    // Remove Markdown hard-break backslashes.
    .replace(/\\[ \t]*\n/g, "\n");
}

// Preserve code blocks while normalizing ordinary Markdown text.
function normalizeMarkdown(text) {
  const segments = String(text)
    .replace(/\r\n/g, "\n")
    .split(/(```[\s\S]*?```)/g);

  return segments
    .map((segment) =>
      segment.startsWith("```")
        ? segment
        : normalizeProseText(segment)
    )
    .join("");
}

// Render inline Markdown safely.
function renderInline(text, parent) {
  const pattern =
    /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_)/g;

  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) {
      parent.appendChild(
        document.createTextNode(text.slice(cursor, match.index))
      );
    }

    const token = match[0];
    let element;

    if (token.startsWith("[")) {
      const linkMatch = token.match(
        /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/
      );

      if (linkMatch) {
        element = document.createElement("a");
        element.textContent = linkMatch[1];
        element.href = linkMatch[2];
        element.target = "_blank";
        element.rel = "noopener noreferrer";
      }
    } else if (token.startsWith("`")) {
      element = document.createElement("code");
      element.textContent = token.slice(1, -1);
    } else if (
      token.startsWith("**") ||
      token.startsWith("__")
    ) {
      element = document.createElement("strong");
      element.textContent = token.slice(2, -2);
    } else if (token.startsWith("~~")) {
      element = document.createElement("del");
      element.textContent = token.slice(2, -2);
    } else {
      element = document.createElement("em");
      element.textContent = token.slice(1, -1);
    }

    if (element) {
      parent.appendChild(element);
    } else {
      parent.appendChild(document.createTextNode(token));
    }

    cursor = match.index + token.length;
  }

  if (cursor < text.length) {
    parent.appendChild(
      document.createTextNode(text.slice(cursor))
    );
  }
}

// Render Markdown responses.
function renderMarkdown(rawText, container) {
  const text = normalizeMarkdown(rawText);
  const lines = text.split("\n");

  let i = 0;

  const isTableDivider = (line) =>
    /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(
      line
    );

  const isTableRow = (line) =>
    line.includes("|") && line.trim().startsWith("|");

  const cellsFrom = (line) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const isList = (line) =>
    /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line);

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Code blocks.
    if (/^\s*```/.test(line)) {
      const opening = line.trim().slice(3).trim();
      const codeLines = [];

      i++;

      while (
        i < lines.length &&
        !/^\s*```/.test(lines[i])
      ) {
        codeLines.push(lines[i++]);
      }

      if (i < lines.length) i++;

      const pre = document.createElement("pre");
      const code = document.createElement("code");

      if (opening) {
        code.className = `language-${opening.replace(
          /[^a-zA-Z0-9_-]/g,
          ""
        )}`;
      }

      code.textContent = codeLines.join("\n");

      pre.appendChild(code);
      container.appendChild(pre);

      continue;
    }

    // Headings.
    const heading = line.match(
      /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/
    );

    if (heading) {
      const h = document.createElement(
        `h${heading[1].length}`
      );

      renderInline(heading[2], h);
      container.appendChild(h);

      i++;
      continue;
    }

    // Horizontal dividers.
    if (
      /^\s*(?:---+|___+|\*\s*\*\s*\*\s*)$/.test(line)
    ) {
      container.appendChild(
        document.createElement("hr")
      );

      i++;
      continue;
    }

    // Tables.
    if (
      isTableRow(line) &&
      i + 1 < lines.length &&
      isTableDivider(lines[i + 1])
    ) {
      const headers = cellsFrom(line);

      const table = document.createElement("table");
      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");

      headers.forEach((value) => {
        const th = document.createElement("th");

        renderInline(value, th);
        headerRow.appendChild(th);
      });

      thead.appendChild(headerRow);
      table.appendChild(thead);

      i += 2;

      const tbody = document.createElement("tbody");

      while (i < lines.length && isTableRow(lines[i])) {
        const row = document.createElement("tr");

        cellsFrom(lines[i++]).forEach((value) => {
          const td = document.createElement("td");

          renderInline(value, td);
          row.appendChild(td);
        });

        tbody.appendChild(row);
      }

      table.appendChild(tbody);

      const tableWrap = document.createElement("div");
      tableWrap.className = "table-wrap";
      tableWrap.appendChild(table);

      container.appendChild(tableWrap);

      continue;
    }

    // Blockquotes.
    if (/^\s*>\s?/.test(line)) {
      const quote = document.createElement("blockquote");

      while (
        i < lines.length &&
        /^\s*>\s?/.test(lines[i])
      ) {
        const p = document.createElement("p");

        renderInline(
          lines[i++].replace(/^\s*>\s?/, ""),
          p
        );

        quote.appendChild(p);
      }

      container.appendChild(quote);

      continue;
    }

    // Ordered and unordered lists.
    if (isList(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);

      const list = document.createElement(
        ordered ? "ol" : "ul"
      );

      while (
        i < lines.length &&
        isList(lines[i]) &&
        /^\s*\d+[.)]\s+/.test(lines[i]) === ordered
      ) {
        const item = document.createElement("li");

        const content = lines[i++].replace(
          /^\s*(?:[-*+]\s+|\d+[.)]\s+)/,
          ""
        );

        renderInline(content, item);
        list.appendChild(item);
      }

      container.appendChild(list);

      continue;
    }

    // Paragraphs.
    const paragraphLines = [];

    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*```/.test(lines[i]) &&
      !/^\s{0,3}#{1,6}\s+/.test(lines[i]) &&
      !isList(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !(
        isTableRow(lines[i]) &&
        i + 1 < lines.length &&
        isTableDivider(lines[i + 1])
      ) &&
      !/^\s*(?:---+|___+|\*\s*\*\s*\*\s*)$/.test(
        lines[i]
      )
    ) {
      paragraphLines.push(lines[i++]);
    }

    const paragraph = document.createElement("p");

    renderInline(
      paragraphLines.join(" "),
      paragraph
    );

    container.appendChild(paragraph);
  }
}

// Keep the chat scrolled to the latest message.
function scrollChatToLatest() {
  requestAnimationFrame(() => {
    chatArea.scrollTo({
      top: chatArea.scrollHeight,
      behavior: "smooth"
    });
  });
}

// Add a chat message.
function addMessage(role, text) {
  const wrapper = document.createElement("article");
  wrapper.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "YOU" : "AI";

  const body = document.createElement("div");
  body.className = "message-body";

  if (role === "assistant") {
    renderMarkdown(text, body);

    const actions = document.createElement("div");
    actions.className = "message-actions";

    // Copy button
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "message-action";
    copyButton.textContent = "Copy";

    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);

        copyButton.textContent = "Copied!";

        setTimeout(() => {
          copyButton.textContent = "Copy";
        }, 1500);
      } catch (error) {
        copyButton.textContent = "Copy failed";

        setTimeout(() => {
          copyButton.textContent = "Copy";
        }, 1500);
      }
    });

    async function regenerateLastAnswer(messageElement, button) {
  if (sendButton.disabled) return;

  const lastMessage = conversation.at(-1);

  if (!lastMessage || lastMessage.role !== "assistant") {
    return;
  }

  sendButton.disabled = true;
  questionInput.disabled = true;
  button.disabled = true;
  button.textContent = "Regenerating...";

  // Remove the previous AI response from conversation history.
  conversation.pop();

  // Remove the old response from the interface.
  messageElement.remove();

  const typing = showTyping();
  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    22000
  );

  try {
    const history = conversation.slice(-20);

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history
      }),
      signal: controller.signal
    });

    const rawBody = await response.text();

    let data = {};

    try {
      data = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      throw new Error("Invalid response from server.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Regeneration failed.");
    }

    typing.remove();

    addMessage("assistant", data.answer);

    conversation.push({
      role: "assistant",
      text: data.answer
    });

    conversation = conversation.slice(-20);

  } catch (error) {
    typing.remove();

    addMessage(
      "assistant",
      `**Unable to regenerate the response.**\n\n${error.message}`
    );

  } finally {
    clearTimeout(timeoutId);

    sendButton.disabled = false;
    questionInput.disabled = false;

    questionInput.focus();
  }
}

    // Regenerate button
    const regenerateButton = document.createElement("button");
    regenerateButton.type = "button";
    regenerateButton.className = "message-action";
    regenerateButton.textContent = "Regenerate";

    regenerateButton.addEventListener("click", () => {
      regenerateLastAnswer(wrapper, regenerateButton);
    });

    actions.append(copyButton, regenerateButton);
    body.appendChild(actions);
  } else {
    body.textContent = text;
  }

  wrapper.append(avatar, body);
  messages.appendChild(wrapper);

  scrollChatToLatest();

  return wrapper;
}

// Display typing animation.
function showTyping() {
  const wrapper = document.createElement("article");

  wrapper.className = "message assistant";

  wrapper.innerHTML =
    '<div class="avatar">AI</div>' +
    '<div class="message-body">' +
    '<div class="typing" aria-label="Thinking">' +
    "<span></span><span></span><span></span>" +
    "</div></div>";

  messages.appendChild(wrapper);

  scrollChatToLatest();

  return wrapper;
}

// Send a question to the backend.
async function askQuestion(question) {
  const trimmed = question.trim();

  if (!trimmed || sendButton.disabled) return;

  welcome.hidden = true;

  addMessage("user", trimmed);

  conversation.push({
    role: "user",
    text: trimmed
  });

  questionInput.value = "";
  questionInput.style.height = "auto";

  sendButton.disabled = true;
  questionInput.disabled = true;

  const typing = showTyping();

  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    22000
  );

  try {
    const history = conversation.slice(-20);

    if (history[0]?.role === "assistant") {
      history.shift();
    }

    const response = await fetch("/api/chat", {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        messages: history
      }),

      signal: controller.signal
    });

    const rawBody = await response.text();

    let data = {};

    try {
      data = rawBody
        ? JSON.parse(rawBody)
        : {};
    } catch {
      data = {
        error:
          rawBody ||
          "Received a non-JSON response from the server."
      };
    }

    typing.remove();

    if (!response.ok) {
      throw new Error(
        data.error || "Something went wrong."
      );
    }

    addMessage("assistant", data.answer);

    conversation.push({
      role: "assistant",
      text: data.answer
    });

    conversation = conversation.slice(-20);

    if (conversation[0]?.role === "assistant") {
      conversation.shift();
    }
  } catch (error) {
    typing.remove();

    // Remove the unanswered turn from conversation history.
    if (
      conversation.at(-1)?.role === "user" &&
      conversation.at(-1)?.text === trimmed
    ) {
      conversation.pop();
    }

    const message =
      error?.name === "AbortError"
        ? "The request took too long and timed out. Please try again."
        : error.message;

    addMessage(
      "assistant",
      `**Sorry, I couldn't answer that.**\n\n${message}`
    );
  } finally {
    clearTimeout(timeoutId);

    sendButton.disabled = false;
    questionInput.disabled = false;

    questionInput.focus();
  }
}

// Submit questions.
form.addEventListener("submit", (event) => {
  event.preventDefault();

  askQuestion(questionInput.value);
});

// Suggested prompt buttons.
document
  .querySelectorAll("[data-prompt]")
  .forEach((button) => {
    button.addEventListener("click", () => {
      askQuestion(button.dataset.prompt);
    });
  });

// Clear chat.
clearButton.addEventListener("click", () => {
  messages.replaceChildren();

  conversation = [];

  welcome.hidden = false;

  questionInput.focus();
});

// Automatically resize the textarea.
questionInput.addEventListener("input", () => {
  questionInput.style.height = "auto";

  questionInput.style.height =
    `${Math.min(questionInput.scrollHeight, 150)}px`;
});

// Enter to send, Shift + Enter for a new line.
questionInput.addEventListener("keydown", (event) => {
  if (
    event.key === "Enter" &&
    !event.shiftKey
  ) {
    event.preventDefault();

    form.requestSubmit();
  }
});