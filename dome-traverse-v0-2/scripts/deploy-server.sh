#!/bin/bash
# ============================================================
#  穹顶穿越 - 自建节点一键部署脚本
#  支持: Xray (VMess/VLess/Trojan/SS) + 证书 + 订阅服务
#  适用: Ubuntu 20.04+ / Debian 11+
# ============================================================

set -e

# ===== 颜色 =====
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# ===== 工具函数 =====
info()  { echo -e "${GREEN}[✓]${NC} $1"; }
warn()  { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; exit 1; }
step()  { echo -e "\n${BLUE}━━━ $1 ━━━${NC}"; }

# ===== 系统检测 =====
check_system() {
    step "系统检测"

    if [ -f /etc/os-release ]; then
        . /etc/os-release
        OS=$ID
        VER=$VERSION_ID
    else
        error "不支持的操作系统"
    fi

    case $OS in
        ubuntu|debian) info "系统: $PRETTY_NAME" ;;
        *) error "仅支持 Ubuntu/Debian" ;;
    esac

    if [ "$(id -u)" -ne 0 ]; then
        error "请以 root 用户运行此脚本"
    fi

    ARCH=$(uname -m)
    case $ARCH in
        x86_64)  XRAY_ARCH="64" ;;
        aarch64) XRAY_ARCH="arm64-v8a" ;;
        *)       error "不支持的架构: $ARCH" ;;
    esac

    info "架构: $ARCH"
}

# ===== 收集配置 =====
collect_config() {
    step "配置信息"

    echo -e "${CYAN}请选择代理协议:${NC}"
    echo "  1) VLess + XTLS (推荐，最快最安全)"
    echo "  2) VMess + WS + TLS (伪装性最强)"
    echo "  3) Trojan (简单高效)"
    echo "  4) Shadowsocks (最轻量)"
    echo "  5) 全部安装 (多协议)"
    read -p "选择 [1-5，默认1]: " PROTOCOL_CHOICE
    PROTOCOL_CHOICE=${PROTOCOL_CHOICE:-1}

    read -p "监听端口 [默认443]: " PORT
    PORT=${PORT:-443}

    # 生成 UUID
    UUID=$(cat /proc/sys/kernel/random/uuid)
    info "UUID: $UUID"

    # 密码
    read -p "设置密码 [默认随机生成]: " PASSWORD
    if [ -z "$PASSWORD" ]; then
        PASSWORD=$(head -c 16 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 16)
    fi
    info "密码: $PASSWORD"

    # 域名（可选）
    echo ""
    read -p "绑定域名 (留空则使用IP，TLS需要域名): " DOMAIN
    if [ -n "$DOMAIN" ]; then
        info "域名: $DOMAIN"
        USE_TLS=true
    else
        SERVER_IP=$(curl -s4 ifconfig.me || curl -s4 ip.sb)
        info "服务器IP: $SERVER_IP"
        USE_TLS=false
        warn "未绑定域名，TLS 证书需手动配置"
    fi

    # 端口伪装
    echo ""
    read -p "是否启用端口伪装 (推荐) [Y/n]: " FAKE_WEB
    FAKE_WEB=${FAKE_WEB:-Y}
}

# ===== 系统优化 =====
optimize_system() {
    step "系统优化"

    apt update -qq && apt install -y -qq curl wget jq unzip socat > /dev/null 2>&1

    # 内核优化
    cat >> /etc/sysctl.conf << 'EOF'
# 网络优化
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
net.ipv4.tcp_fastopen = 3
net.ipv4.tcp_max_syn_backlog = 8192
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_fin_timeout = 15
net.ipv4.tcp_keepalive_time = 1200
net.ipv4.ip_local_port_range = 10000 65535
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
EOF
    sysctl -p > /dev/null 2>&1
    info "内核参数优化完成 (BBR 已启用)"

    # 防火墙
    if command -v ufw &> /dev/null; then
        ufw allow $PORT/tcp > /dev/null 2>&1
        ufw allow 80/tcp > /dev/null 2>&1
        info "防火墙已放行端口 $PORT"
    fi
}

# ===== 安装 Xray =====
install_xray() {
    step "安装 Xray"

    bash <(curl -Ls https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh) > /dev/null 2>&1
    XRAY_VER=$(xray version 2>/dev/null | head -1 | awk '{print $2}')
    info "Xray $XRAY_VER 安装完成"
}

# ===== 申请证书 =====
setup_cert() {
    if [ "$USE_TLS" != "true" ]; then
        return
    fi

    step "申请 TLS 证书"

    # 安装 acme.sh
    if [ ! -f ~/.acme.sh/acme.sh ]; then
        curl https://get.acme.sh | sh -s email=admin@${DOMAIN} > /dev/null 2>&1
    fi

    # 停止可能占用 80 端口的服务
    systemctl stop nginx 2>/dev/null || true
    systemctl stop apache2 2>/dev/null || true

    # 申请证书
    ~/.acme.sh/acme.sh --issue -d $DOMAIN --standalone --keylength ec-256 2>&1 || {
        warn "证书申请失败，尝试使用 HTTP 验证..."
        ~/.acme.sh/acme.sh --issue -d $DOMAIN --standalone 2>&1 || {
            warn "证书申请失败，将使用自签名证书"
            USE_TLS=false
            return
        }
    }

    # 安装证书
    CERT_DIR="/etc/xray/cert"
    mkdir -p $CERT_DIR
    ~/.acme.sh/acme.sh --install-cert -d $DOMAIN --ecc \
        --key-file       $CERT_DIR/key.pem \
        --fullchain-file $CERT_DIR/cert.pem 2>&1

    info "证书已安装到 $CERT_DIR"

    # 设置自动续期
    ~/.acme.sh/acme.sh --install-cronjob 2>&1 || true
    info "证书自动续期已设置"
}

# ===== 生成 Xray 配置 =====
gen_xray_config() {
    step "生成 Xray 配置"

    CERT_DIR="/etc/xray/cert"
    CONFIG="/usr/local/etc/xray/config.json"
    INBOUNDS=""
    SUB_NODES=""

    # VLess + XTLS
    if [ "$PROTOCOL_CHOICE" = "1" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        VLESS_PORT=$PORT
        if [ "$PROTOCOL_CHOICE" = "5" ]; then
            VLESS_PORT=$PORT
        fi

        VLESS_INBOUND=$(cat << VEOF
    {
      "listen": "0.0.0.0",
      "port": $VLESS_PORT,
      "protocol": "vless",
      "settings": {
        "clients": [{"id": "$UUID", "flow": "xtls-rprx-vision"}],
        "decryption": "none"
      },
      "streamSettings": {
        "network": "tcp",
        "security": "tls",
        "tlsSettings": {
          "minVersion": "1.2",
          "certificates": [{"certificateFile": "$CERT_DIR/cert.pem", "keyFile": "$CERT_DIR/key.pem"}]
        }
      },
      "sniffing": {"enabled": true, "destOverride": ["http", "tls"]}
    }
VEOF
        )
        INBOUNDS="${INBOUNDS:+$INBOUNDS,}$VLESS_INBOUND"

        NODE_URI="vless://${UUID}@${DOMAIN:-$SERVER_IP}:${VLESS_PORT}?encryption=none&flow=xtls-rprx-vision&security=tls&sni=${DOMAIN}&type=tcp#穹顶穿越-VLess"
        SUB_NODES="${SUB_NODES}${NODE_URI}\n"
        info "VLess + XTLS 端口: $VLESS_PORT"
    fi

    # VMess + WS
    if [ "$PROTOCOL_CHOICE" = "2" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        VMESS_PORT=$((PORT + 1))
        VMESS_UUID=$(cat /proc/sys/kernel/random/uuid)

        VMESS_INBOUND=$(cat << VMEOF
    {
      "listen": "0.0.0.0",
      "port": $VMESS_PORT,
      "protocol": "vmess",
      "settings": {
        "clients": [{"id": "$VMESS_UUID", "alterId": 0}]
      },
      "streamSettings": {
        "network": "ws",
        "wsSettings": {"path": "/vmess"},
        "security": "$([ "$USE_TLS" = "true" ] && echo "tls" || echo "none")",
        "tlsSettings": {
          "certificates": [{"certificateFile": "$CERT_DIR/cert.pem", "keyFile": "$CERT_DIR/key.pem"}]
        }
      },
      "sniffing": {"enabled": true, "destOverride": ["http", "tls"]}
    }
VMEOF
        )
        INBOUNDS="${INBOUNDS:+$INBOUNDS,}$VMESS_INBOUND"

        VMESS_JSON="{\"v\":\"2\",\"ps\":\"穹顶穿越-VMess\",\"add\":\"${DOMAIN:-$SERVER_IP}\",\"port\":\"$VMESS_PORT\",\"id\":\"$VMESS_UUID\",\"aid\":\"0\",\"net\":\"ws\",\"type\":\"none\",\"host\":\"${DOMAIN}\",\"path\":\"/vmess\",\"tls\":\"$([ "$USE_TLS" = "true" ] && echo "tls" || echo "none")\"}"
        NODE_URI="vmess://$(echo -n $VMESS_JSON | base64 -w0)"
        SUB_NODES="${SUB_NODES}${NODE_URI}\n"
        info "VMess + WS 端口: $VMESS_PORT"
    fi

    # Trojan
    if [ "$PROTOCOL_CHOICE" = "3" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        TROJAN_PORT=$((PORT + 2))

        TROJAN_INBOUND=$(cat << TEOF
    {
      "listen": "0.0.0.0",
      "port": $TROJAN_PORT,
      "protocol": "trojan",
      "settings": {
        "clients": [{"password": "$PASSWORD"}]
      },
      "streamSettings": {
        "network": "tcp",
        "security": "tls",
        "tlsSettings": {
          "certificates": [{"certificateFile": "$CERT_DIR/cert.pem", "keyFile": "$CERT_DIR/key.pem"}]
        }
      },
      "sniffing": {"enabled": true, "destOverride": ["http", "tls"]}
    }
TEOF
        )
        INBOUNDS="${INBOUNDS:+$INBOUNDS,}$TROJAN_INBOUND"

        NODE_URI="trojan://${PASSWORD}@${DOMAIN:-$SERVER_IP}:${TROJAN_PORT}?security=tls&sni=${DOMAIN}&type=tcp#穹顶穿越-Trojan"
        SUB_NODES="${SUB_NODES}${NODE_URI}\n"
        info "Trojan 端口: $TROJAN_PORT"
    fi

    # Shadowsocks
    if [ "$PROTOCOL_CHOICE" = "4" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        SS_PORT=$((PORT + 3))
        SS_METHOD="chacha20-ietf-poly1305"

        SS_INBOUND=$(cat << SEOF
    {
      "listen": "0.0.0.0",
      "port": $SS_PORT,
      "protocol": "shadowsocks",
      "settings": {
        "method": "$SS_METHOD",
        "password": "$PASSWORD"
      },
      "sniffing": {"enabled": true, "destOverride": ["http", "tls"]}
    }
SEOF
        )
        INBOUNDS="${INBOUNDS:+$INBOUNDS,}$SS_INBOUND"

        SS_URI="ss://$(echo -n ${SS_METHOD}:${PASSWORD} | base64 -w0)@${DOMAIN:-$SERVER_IP}:${SS_PORT}#穹顶穿越-SS"
        SUB_NODES="${SUB_NODES}${SS_URI}\n"
        info "Shadowsocks 端口: $SS_PORT"
    fi

    # 写入配置
    cat > $CONFIG << CEOF
{
  "log": {"loglevel": "warning"},
  "inbounds": [
$INBOUNDS
  ],
  "outbounds": [
    {"protocol": "freedom", "tag": "direct"},
    {"protocol": "blackhole", "tag": "blocked"}
  ],
  "routing": {
    "rules": [
      {"type": "field", "outboundTag": "blocked", "protocol": ["bittorrent"]},
      {"type": "field", "outboundTag": "direct", "domain": ["geosite:cn"]},
      {"type": "field", "outboundTag": "direct", "ip": ["geoip:cn"]}
    ]
  }
}
CEOF

    info "配置已写入 $CONFIG"
}

# ===== 订阅服务 =====
setup_subscription() {
    step "配置订阅服务"

    SUB_FILE="/var/www/html/sub"
    mkdir -p /var/www/html

    # 写入订阅内容
    echo -e "$SUB_NODES" | base64 -w0 > $SUB_FILE

    # 安装 nginx 提供订阅
    if ! command -v nginx &> /dev/null; then
        apt install -y -qq nginx > /dev/null 2>&1
    fi

    cat > /etc/nginx/sites-available/subscription << 'NFEOF'
server {
    listen 8888;
    server_name _;
    root /var/www/html;

    location /sub {
        default_type text/plain;
        add_header Access-Control-Allow-Origin *;
    }
}
NFEOF

    ln -sf /etc/nginx/sites-available/subscription /etc/nginx/sites-enabled/
    rm -f /etc/nginx/sites-enabled/default
    nginx -t > /dev/null 2>&1 && systemctl restart nginx

    SUB_URL="http://${DOMAIN:-$SERVER_IP}:8888/sub"
    info "订阅地址: $SUB_URL"
}

# ===== 伪装网站 =====
setup_fake_site() {
    if [ "$FAKE_WEB" != "Y" ] && [ "$FAKE_WEB" != "y" ]; then
        return
    fi

    step "配置伪装网站"

    # 下载一个简单的静态模板
    if [ ! -f /var/www/html/index.html ]; then
        cat > /var/www/html/index.html << 'HEOF'
<!DOCTYPE html>
<html><head><title>Welcome</title></head>
<body><h1>Welcome to nginx!</h1></body></html>
HEOF
    fi

    info "伪装网站已配置"
}

# ===== 启动服务 =====
start_service() {
    step "启动服务"

    systemctl daemon-reload
    systemctl enable xray
    systemctl restart xray
    sleep 1

    if systemctl is-active --quiet xray; then
        info "Xray 启动成功"
    else
        error "Xray 启动失败，请检查日志: journalctl -u xray"
    fi

    # 开放端口
    if command -v ufw &> /dev/null; then
        ufw allow 8888/tcp > /dev/null 2>&1
    fi
}

# ===== 输出信息 =====
print_result() {
    step "部署完成"

    echo ""
    echo -e "${GREEN}╔══════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║          穹顶穿越 - 节点部署信息               ║${NC}"
    echo -e "${GREEN}╠══════════════════════════════════════════════════╣${NC}"
    echo ""

    echo -e "${CYAN}服务器信息:${NC}"
    echo -e "  IP: ${YELLOW}${DOMAIN:-$SERVER_IP}${NC}"
    echo ""

    echo -e "${CYAN}协议信息:${NC}"
    if [ "$PROTOCOL_CHOICE" = "1" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        echo -e "  VLess+XTLS: ${YELLOW}端口 $PORT${NC}"
        echo -e "  UUID: ${YELLOW}$UUID${NC}"
    fi
    if [ "$PROTOCOL_CHOICE" = "2" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        echo -e "  VMess+WS:   ${YELLOW}端口 $((PORT+1))${NC}"
    fi
    if [ "$PROTOCOL_CHOICE" = "3" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        echo -e "  Trojan:     ${YELLOW}端口 $((PORT+2))${NC}"
    fi
    if [ "$PROTOCOL_CHOICE" = "4" ] || [ "$PROTOCOL_CHOICE" = "5" ]; then
        echo -e "  SS:         ${YELLOW}端口 $((PORT+3))${NC}"
    fi
    echo ""

    echo -e "${CYAN}密码/UUID:${NC}"
    echo -e "  UUID:   ${YELLOW}$UUID${NC}"
    echo -e "  密码:   ${YELLOW}$PASSWORD${NC}"
    echo ""

    echo -e "${CYAN}订阅地址 (复制到穹顶穿越插件):${NC}"
    echo -e "  ${YELLOW}$SUB_URL${NC}"
    echo ""

    echo -e "${CYAN}节点链接:${NC}"
    echo -e "$SUB_NODES" | while IFS= read -r line; do
        [ -n "$line" ] && echo -e "  ${YELLOW}$line${NC}"
    done
    echo ""

    echo -e "${CYAN}管理命令:${NC}"
    echo -e "  查看状态:  ${YELLOW}systemctl status xray${NC}"
    echo -e "  查看日志:  ${YELLOW}journalctl -u xray -f${NC}"
    echo -e "  重启服务:  ${YELLOW}systemctl restart xray${NC}"
    echo -e "  修改配置:  ${YELLOW}vi /usr/local/etc/xray/config.json${NC}"
    echo ""

    echo -e "${GREEN}╚══════════════════════════════════════════════════╝${NC}"
    echo ""

    # 保存信息到文件
    cat > /root/dome-traverse-node.txt << INFOEOF
====================================
  穹顶穿越 - 节点信息
  部署时间: $(date)
====================================

服务器: ${DOMAIN:-$SERVER_IP}
UUID:   $UUID
密码:   $PASSWORD

订阅地址:
$SUB_URL

节点链接:
$(echo -e "$SUB_NODES")

管理命令:
  systemctl status xray
  systemctl restart xray
  journalctl -u xray -f
  vi /usr/local/etc/xray/config.json
====================================
INFOEOF

    info "信息已保存到 /root/dome-traverse-node.txt"
}

# ===== 主流程 =====
main() {
    echo ""
    echo -e "${CYAN}╔══════════════════════════════════════╗${NC}"
    echo -e "${CYAN}║    穹顶穿越 - 自建节点部署工具      ║${NC}"
    echo -e "${CYAN}╚══════════════════════════════════════╝${NC}"
    echo ""

    check_system
    collect_config
    optimize_system
    install_xray
    setup_cert
    gen_xray_config
    setup_subscription
    setup_fake_site
    start_service
    print_result
}

main "$@"
