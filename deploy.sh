#!/usr/bin/env bash
# 泌阳项目信息服务平台 —— 一键发布脚本
# 用法：
#   ./deploy.sh              # 构建并发布
#   ./deploy.sh --skip-build # 跳过构建，直接发布现有 dist
#   ./deploy.sh --rollback   # 回滚到上一版本（最近一个备份）
#
# 依赖：pnpm、ssh、scp、curl；服务器需已授权 ~/.ssh/biyang-deploy 公钥。

set -euo pipefail

# ============ 配置（按需修改） ============
SSH_KEY="${SSH_KEY:-$HOME/.ssh/biyang-deploy}"
SSH_HOST="${SSH_HOST:-8.153.180.201}"
SSH_USER="${SSH_USER:-root}"
SSH_PORT="${SSH_PORT:-22}"
REMOTE_ROOT="${REMOTE_ROOT:-/var/www/rural-areas}"
SITE_URL="${SITE_URL:-https://bynync.top/app}"
SITE_URL="${SITE_URL%/}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
# ==========================================

SKIP_BUILD=0
ROLLBACK=0
for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=1 ;;
    --rollback)   ROLLBACK=1 ;;
    -h|--help)
      echo "用法: ./deploy.sh [--skip-build] [--rollback]"
      echo "  --skip-build  跳过 pnpm build，直接发布现有 dist"
      echo "  --rollback    回滚到最近一个备份版本"
      exit 0 ;;
    *) echo "未知参数: $arg"; exit 1 ;;
  esac
done

# 注意：ssh 用小写 -p 指定端口，scp 用大写 -P，两者不能共用同一组参数
SSH_OPTS=(-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=15 -o BatchMode=yes -i "$SSH_KEY")
SCP_OPTS=(-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=15 -o BatchMode=yes -i "$SSH_KEY" -P "$SSH_PORT")
SSH_CMD="ssh ${SSH_OPTS[*]} -p $SSH_PORT ${SSH_USER}@${SSH_HOST}"

log()  { printf '\033[1;34m[deploy]\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m[  ok  ]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[ warn ]\033[0m %s\n' "$*"; }
err()  { printf '\033[1;31m[ fail ]\033[0m %s\n' "$*" >&2; }

# 前置检查
[ -f "$SSH_KEY" ] || { err "SSH 密钥不存在: $SSH_KEY"; exit 1; }
command -v ssh >/dev/null || { err "缺少 ssh"; exit 1; }
command -v scp >/dev/null || { err "缺少 scp"; exit 1; }

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

# ---------- 回滚模式 ----------
if [ "$ROLLBACK" -eq 1 ]; then
  log "查找最近备份..."
  BAK=$($SSH_CMD "ls -1d ${REMOTE_ROOT}/front.bak.* 2>/dev/null | sort -r | head -1" | tr -d '\r')
  [ -n "$BAK" ] || { err "服务器上没有可用备份"; exit 1; }
  log "回滚到: $BAK"
  $SSH_CMD "set -e
    rm -rf ${REMOTE_ROOT}/front.rollback-old
    mv ${REMOTE_ROOT}/front ${REMOTE_ROOT}/front.rollback-old
    cp -a '$BAK' ${REMOTE_ROOT}/front
    nginx -t >/dev/null 2>&1 && nginx -s reload
    rm -rf ${REMOTE_ROOT}/front.rollback-old
    echo ROLLBACK_DONE"
  ok "已回滚，验证: $SITE_URL"
  exit 0
fi

# ---------- 发布模式 ----------
if [ "$SKIP_BUILD" -eq 0 ]; then
  log "执行本地构建..."
  pnpm build
  ok "构建完成"
else
  warn "跳过构建，使用现有 dist"
fi

[ -f dist/index.html ] || { err "dist/index.html 不存在，请先构建"; exit 1; }

log "测试服务器连接..."
$SSH_CMD "echo CONN_OK" | grep -q CONN_OK || { err "无法连接服务器"; exit 1; }
ok "服务器连接正常"

TS=$(date +%Y%m%d%H%M%S)
STAMPED_BAK="${REMOTE_ROOT}/front.bak.${TS}"

log "备份现有站点 -> $(basename "$STAMPED_BAK")"
$SSH_CMD "set -e
  [ -d ${REMOTE_ROOT}/front ] || { echo 'front 目录不存在'; exit 1; }
  cp -a ${REMOTE_ROOT}/front '$STAMPED_BAK'
  rm -rf ${REMOTE_ROOT}/front.new
  mkdir -p ${REMOTE_ROOT}/front.new"

# 失败回滚：上传/切换过程中出错则恢复
cleanup_on_fail() {
  err "发布失败，尝试回滚到 $(basename "$STAMPED_BAK")"
  $SSH_CMD "set -e
    [ -d '$STAMPED_BAK' ] || exit 0
    rm -rf ${REMOTE_ROOT}/front.failed
    [ -d ${REMOTE_ROOT}/front ] && mv ${REMOTE_ROOT}/front ${REMOTE_ROOT}/front.failed || true
    cp -a '$STAMPED_BAK' ${REMOTE_ROOT}/front
    nginx -s reload >/dev/null 2>&1 || true
    rm -rf ${REMOTE_ROOT}/front.failed ${REMOTE_ROOT}/front.new" 2>/dev/null || true
  err "已回滚，请检查错误后重试"
}
trap cleanup_on_fail ERR

log "上传 dist 到服务器..."
scp "${SCP_OPTS[@]}" -r dist/. "${SSH_USER}@${SSH_HOST}:${REMOTE_ROOT}/front.new/" >/dev/null
FILE_COUNT=$(find dist -type f | wc -l | tr -d ' ')
ok "上传完成（$FILE_COUNT 个文件）"

log "原子切换目录并重载 nginx..."
$SSH_CMD "set -e
  chown -R nginx:nginx ${REMOTE_ROOT}/front.new 2>/dev/null || chown -R www-data:www-data ${REMOTE_ROOT}/front.new 2>/dev/null || true
  nginx -t >/dev/null 2>&1 || { echo 'nginx 配置校验失败'; exit 1; }
  rm -rf ${REMOTE_ROOT}/front.old
  mv ${REMOTE_ROOT}/front ${REMOTE_ROOT}/front.old
  mv ${REMOTE_ROOT}/front.new ${REMOTE_ROOT}/front
  nginx -s reload
  rm -rf ${REMOTE_ROOT}/front.old"
trap - ERR
ok "切换完成"

# 清理旧备份，保留最近 N 个
$SSH_CMD "ls -1d ${REMOTE_ROOT}/front.bak.* 2>/dev/null | sort -r | tail -n +$((KEEP_BACKUPS+1)) | xargs -r rm -rf" || true

# 从服务器本机发起验证：本机网络未必能直连域名（代理/证书问题会误报），
# 服务器上的 nginx 与公网入口一致，能真实反映发布结果。
log "验证公网访问..."
for path in "" "/projects" "/engineering/2" "/standards" "/favicon.svg"; do
  code=$($SSH_CMD "curl -sL -m 15 -o /dev/null -w '%{http_code}' '${SITE_URL}${path}'" | tr -d '\r')
  if [ "$code" = "200" ]; then
    ok "${path:-/(首页)} -> 200"
  else
    err "${path:-/(首页)} -> ${code}"
    err "发布后验证失败，建议执行 ./deploy.sh --rollback"
    exit 1
  fi
done

echo
ok "发布成功！访问: ${SITE_URL}/"
log "回滚命令: ./deploy.sh --rollback"
