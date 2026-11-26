# claude-auto: Claude Code through the local claude-code-router gateway (fallback providers on 429/5xx, cheap model for
# background calls and subagents). Source this file from ~/.bashrc or ~/.zshrc (install.sh does it).
#   claude-auto [claude args...]   start/refresh the gateway, then launch claude through it
#   claude-auto-status             gateway health + current fallback chain
#   claude-auto-sync               re-read API keys from the environment into the gateway (restarts it)
# Plain `claude` is untouched: it still talks to Anthropic directly.
CLAUDE_STACK_DIR="${CLAUDE_STACK_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]:-${(%):-%x}}")" && pwd)}"
CCR_GATEWAY="http://127.0.0.1:3456"

_ccr_health() { curl -fsS -m 3 "$CCR_GATEWAY/health" >/dev/null 2>&1; }
_ccr_keyhash() { printf '%s|%s|%s|%s|%s|%s' "$ANTHROPIC_API_KEY" "$OPENROUTER_API_KEY" "$GEMINI_API_KEY" "$GOOGLE_API_KEY" "$DEEPSEEK_API_KEY" "$CCR_ALLOW_PAID" | sha256sum | cut -c1-16; }
# The gateway's own client key (CCR keeps it in its config database); used as ANTHROPIC_AUTH_TOKEN. Never printed.
_ccr_client_key() {
  node -e '
    const {execSync}=require("child_process"),path=require("path"),os=require("os");
    const D=require(path.join(execSync("npm root -g").toString().trim(),"@musistudio/claude-code-router/node_modules/better-sqlite3"));
    const db=new D(path.join(os.homedir(),".claude-code-router/config.sqlite"),{readonly:true});
    const k=db.prepare("select encrypted_key, encryption from api_keys order by created_at limit 1").get();
    process.stdout.write(k && k.encryption==="plain" ? k.encrypted_key : "");'
}

claude-auto-sync() {
  command -v ccr >/dev/null || { echo "ccr not installed: run tools/claude-stack/install.sh"; return 1; }
  ccr stop >/dev/null 2>&1
  node "$CLAUDE_STACK_DIR/ccr-sync.mjs" || return 1
  _ccr_keyhash > "$HOME/.claude-code-router/.claude-auto-keys"
  ccr start --no-open >/dev/null 2>&1
  for _ in $(seq 1 20); do _ccr_health && return 0; sleep 0.5; done
  echo "gateway did not come up: run 'ccr serve' to see why"; return 1
}

claude-auto-status() {
  if _ccr_health; then echo "gateway: up ($CCR_GATEWAY)"; else echo "gateway: down"; fi
  node -e '
    const {execSync}=require("child_process"),path=require("path"),os=require("os");
    const D=require(path.join(execSync("npm root -g").toString().trim(),"@musistudio/claude-code-router/node_modules/better-sqlite3"));
    const c=JSON.parse(new D(path.join(os.homedir(),".claude-code-router/config.sqlite"),{readonly:true}).prepare("select value_json from app_config").get().value_json);
    console.log("providers:", c.Providers.map(p=>p.name).join(", ")||"(none)"); console.log("fallback:", c.Router.fallback.mode, c.Router.fallback.models.join(" → ")||"-");'
}

claude-auto() {
  command -v ccr >/dev/null || { echo "ccr not installed: run tools/claude-stack/install.sh"; return 1; }
  if [ "$(cat "$HOME/.claude-code-router/.claude-auto-keys" 2>/dev/null)" != "$(_ccr_keyhash)" ] || ! _ccr_health; then claude-auto-sync || return 1; fi
  local key; key="$(_ccr_client_key)"
  [ -n "$key" ] || { echo "no gateway client key yet: open 'ccr ui' → API Keys → create one, then retry"; return 1; }
  ANTHROPIC_BASE_URL="$CCR_GATEWAY" ANTHROPIC_AUTH_TOKEN="$key" ANTHROPIC_API_KEY="" claude "$@"
}
