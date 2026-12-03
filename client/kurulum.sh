#!/usr/bin/env bash
# Colony Wiki kurulumu. Bu dosya __NAME__ için üretildi ve ortak şifreyi içerir: paylaşma, sakladıktan sonra silebilirsin.
#
# Yaptıkları:
#   1. ~/.config/colony-wiki/config  -> adres, isim, şifre (yalnız senin okuyabileceğin izinle)
#   2. plasma-wiki (`wiki` komutu)    -> yoksa uv ya da pipx ile kurar
#   3. ~/.local/bin/colony-wiki       -> yardımcı komut (sync, push, new, ...)
#   4. colony-wiki skill'i            -> ~/.claude/skills (Claude Code) ve ~/.agents/skills (Codex)
#   5. git kimlik yardımcısı          -> yalnız bu adres için, şifreyi config dosyasından okur
#   6. wiki'leri ~/colony-wiki/<ad> altına klonlar
set -euo pipefail

COLONY_URL='__URL__'
COLONY_NAME='__NAME__'
COLONY_PASSWORD='__PASSWORD__'

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
say() { printf '\033[1;35m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mHATA:\033[0m %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null 2>&1 || fail "git kurulu değil. Önce git kur (macOS: xcode-select --install, Ubuntu: sudo apt install git)."
command -v curl >/dev/null 2>&1 || fail "curl kurulu değil."

ORIGINAL_PATH=$PATH
BIN="$HOME/.local/bin"
mkdir -p "$BIN"
export PATH="$BIN:$HOME/.cargo/bin:$PATH"

fetch() { # path, destination
  printf 'user = "%s:%s"\n' "$COLONY_NAME" "$COLONY_PASSWORD" | curl -K - -fsSL --retry 2 "$COLONY_URL/$1" -o "$2" \
    || fail "$COLONY_URL/$1 indirilemedi"
}

# 1. ayarlar
say "Ayarlar yazılıyor: ~/.config/colony-wiki/config"
CONF_DIR="$HOME/.config/colony-wiki"
mkdir -p "$CONF_DIR"
chmod 700 "$CONF_DIR"
( umask 077
  cat >"$CONF_DIR/config" <<EOF
# Colony Wiki ayarları. Şifre burada; kimseye gösterme, wiki'ye ya da sohbete yazma.
COLONY_URL='$COLONY_URL'
COLONY_NAME='$COLONY_NAME'
COLONY_PASSWORD='$COLONY_PASSWORD'
COLONY_DIR="\$HOME/colony-wiki"
EOF
)
chmod 600 "$CONF_DIR/config"

# 2. plasma-wiki
if command -v wiki >/dev/null 2>&1 && wiki --help 2>/dev/null | grep -qi "lint"; then
  say "plasma-wiki zaten kurulu ($(wiki --version 2>/dev/null | head -1))"
else
  say "plasma-wiki kuruluyor"
  if command -v uv >/dev/null 2>&1; then
    uv tool install plasma-wiki
  elif command -v pipx >/dev/null 2>&1; then
    pipx install plasma-wiki
  else
    say "uv kuruluyor (https://astral.sh/uv)"
    curl -LsSf https://astral.sh/uv/install.sh | sh
    export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
    uv tool install plasma-wiki
  fi
  command -v wiki >/dev/null 2>&1 || fail "wiki komutu kurulamadı. Elle dene: uv tool install plasma-wiki"
fi

# 3. yardımcı komut
say "colony-wiki komutu kuruluyor: $BIN/colony-wiki"
fetch dl/colony-wiki "$BIN/colony-wiki.tmp"
chmod +x "$BIN/colony-wiki.tmp"
mv "$BIN/colony-wiki.tmp" "$BIN/colony-wiki"

# 4. skill
for dir in "$HOME/.claude/skills/colony-wiki" "$HOME/.agents/skills/colony-wiki"; do
  say "Skill kuruluyor: $dir"
  mkdir -p "$dir/agents"
  fetch dl/skill/SKILL.md "$dir/SKILL.md"
  fetch dl/skill/agents/openai.yaml "$dir/agents/openai.yaml"
done

# 5. git kimlik yardımcısı (yalnız bu adres için)
say "git kimlik yardımcısı ayarlanıyor ($COLONY_URL)"
git config --global --unset-all "credential.$COLONY_URL.helper" >/dev/null 2>&1 || true
git config --global --add "credential.$COLONY_URL.helper" ""
git config --global --add "credential.$COLONY_URL.helper" '!"$HOME/.local/bin/colony-wiki" credential'

# 6. wiki'ler
say "Wiki'ler klonlanıyor: ~/colony-wiki/"
"$BIN/colony-wiki" sync

echo
bold "Kurulum tamam, $COLONY_NAME."
echo "  Web:       $COLONY_URL  (girişte adını seç: $COLONY_NAME, şifre: $COLONY_PASSWORD)"
echo "  Wiki'ler:  ~/colony-wiki/"
echo "  Komut:     colony-wiki help"
echo "  Skill:     colony-wiki (gizli; Claude Code'da /colony-wiki, Codex'te \$colony-wiki ile çağır)."
echo "             Yüklenmesi için ajan oturumunu yeniden başlat."
case ":$ORIGINAL_PATH:" in
  *":$BIN:"*) ;;
  *) echo
     echo "  Not: $BIN PATH'te değil. Kabuk ayarına (ör. ~/.bashrc ya da ~/.zshrc) ekle:"
     echo "    export PATH=\"\$HOME/.local/bin:\$PATH\"" ;;
esac
