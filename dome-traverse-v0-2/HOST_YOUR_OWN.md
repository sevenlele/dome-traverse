# 自建代理节点方案

## 一、VPS 选择（从便宜到稳定）

### 💰 最低成本方案（$1-3/月）

| 厂商 | 价格 | 配置 | 线路 | 推荐度 |
|------|------|------|------|--------|
| **RackNerd** | $10.98/年 (~$0.9/月) | 1C/1G/20G SSD/1T流量 | 美国 | ⭐⭐⭐ |
| **CloudCone** | $14.99/年 (~$1.25/月) | 1C/1G/20G SSD/3T流量 | 美国洛杉矶 | ⭐⭐⭐ |
| **Vultr** | $2.5/月 | 1C/512M/10G/0.5T流量 | 全球多机房 | ⭐⭐⭐⭐ |
| **DigitalOcean** | $4/月 | 1C/512M/10G/0.5T流量 | 全球多机房 | ⭐⭐⭐⭐ |
| **BandwagonHost** | $49.99/年 (~$4.2/月) | 1C/1G/20G/1T流量 | 美国 CN2 GIA | ⭐⭐⭐⭐⭐ |
| **AWS Lightsail** | $3.5/月 | 1C/512M/20G/1T流量 | 全球 | ⭐⭐⭐⭐ |

### 🏆 推荐选择

| 需求 | 推荐 | 理由 |
|------|------|------|
| 极致便宜 | RackNerd $10.98/年 | 年付不到 ¥80 |
| 稳定好用 | BandwagonHost CN2 GIA | 三网 CN2 GIA 线路，延迟低 |
| 灵活测试 | Vultr $2.5/月 | 按小时计费，随时删除不扣费 |
| 国内访问快 | 香港/日本 VPS | 延迟 30-80ms |

### 🌏 推荐机房（按国内延迟排序）

```
香港       ≈ 30-60ms    最快，但贵
日本东京   ≈ 50-80ms    快，性价比高
新加坡     ≈ 60-100ms   中等
美国洛杉矶 ≈ 150-200ms  便宜，CN2 GIA 线路可到 130ms
欧洲       ≈ 200-300ms  最便宜，延迟高
```

---

## 二、代理协议选择

| 协议 | 安全性 | 速度 | 伪装性 | 推荐度 |
|------|--------|------|--------|--------|
| **VMess+WS+TLS** | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | 首选 |
| **VLess+XTLS** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | 性能首选 |
| **Trojan** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | 简单高效 |
| **Hysteria2** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | UDP 加速 |
| **Shadowsocks** | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐ | 经典方案 |

### 推荐组合

| 场景 | 方案 | 说明 |
|------|------|------|
| **新手首选** | Trojan | 配置简单，性能好 |
| **最安全** | VMess+WS+TLS + Cloudflare CDN | 流量伪装成 HTTPS 网站 |
| **最快** | VLess+XTLS / Hysteria2 | 低延迟高吞吐 |
| **最便宜** | Shadowsocks | 资源占用最小 |

---

## 三、一键部署脚本

### 方案 A：Xray 一键脚本（推荐）

支持 VMess/VLess/Trojan/Shadowsocks 多协议

```bash
# 下载并运行
bash <(curl -Ls https://raw.githubusercontent.com/vaxilu/x-ui/master/install.sh)
```

安装后访问 `http://你的IP:端口` 管理面板，默认账号密码在安装完成时显示。

### 方案 B：Trojan 一键部署

```bash
# 安装
curl -O https://raw.githubusercontent.com/trojan-gfw/trojan-quickstart/master/trojan-quickstart.sh
sudo bash trojan-quickstart.sh

# 配置
vi /usr/local/etc/trojan/config.json
```

### 方案 C：Shadowsocks 最简方案

```bash
# 安装
apt update && apt install -y shadowsocks-libev

# 配置
cat > /etc/shadowsocks-libev/config.json << 'EOF'
{
    "server": "0.0.0.0",
    "server_port": 8388,
    "password": "你的密码",
    "method": "chacha20-ietf-poly1305",
    "timeout": 300
}
EOF

# 启动
systemctl enable --now shadowsocks-libev
```

---

## 四、推荐方案：Xray + 多协议

### 服务器准备

```bash
# 1. 更新系统
apt update && apt upgrade -y

# 2. 安装必要工具
apt install -y curl wget socat

# 3. 申请证书（需要域名）
curl https://get.acme.sh | sh
~/.acme.sh/acme.sh --issue -d your-domain.com --standalone

# 4. 安装 Xray
bash <(curl -Ls https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh)
```

### 配置示例（Xray 多协议）

```json
{
  "inbounds": [
    {
      "port": 443,
      "protocol": "vless",
      "settings": {
        "clients": [
          {
            "id": "你的UUID",
            "flow": "xtls-rprx-vision"
          }
        ],
        "decryption": "none"
      },
      "streamSettings": {
        "network": "tcp",
        "security": "tls",
        "tlsSettings": {
          "certificates": [
            {
              "certificateFile": "/etc/xray/cert.pem",
              "keyFile": "/etc/xray/key.pem"
            }
          ]
        }
      }
    },
    {
      "port": 8080,
      "protocol": "trojan",
      "settings": {
        "clients": [
          {
            "password": "你的密码"
          }
        ]
      },
      "streamSettings": {
        "network": "tcp",
        "security": "none"
      }
    }
  ],
  "outbounds": [
    { "protocol": "freedom" }
  ]
}
```

---

## 五、接入穹顶穿越插件

部署完成后，将节点信息添加到插件：

### 方式 1：手动添加
- 打开插件 → 设置 → 代理服务器 → 添加
- 填入协议、地址、端口

### 方式 2：订阅链接
Xray 面板通常自动生成订阅链接：
- 复制订阅 URL
- 插件 → 订阅管理 → 添加订阅
- 自动解析节点

### 方式 3：URI 导入
```
vless://UUID@你的IP:443?type=tcp&security=tls#节点名
trojan://密码@你的IP:8080#节点名
```

---

## 六、成本对比

| 方案 | 月费 | 年费 | 延迟 | 流量 |
|------|------|------|------|------|
| 免费节点 | ¥0 | ¥0 | 不稳定 | 共享 |
| RackNerd | ¥6 | ¥75 | 150ms | 1T/月 |
| BandwagonHost | ¥30 | ¥360 | 130ms | 1T/月 |
| 香港 VPS | ¥30-50 | ¥360-600 | 40ms | 0.5-1T/月 |
| 日本 VPS | ¥20-40 | ¥240-480 | 60ms | 0.5-1T/月 |

**最低成本：** RackNerd 年付 $10.98（约 ¥75/年，¥6/月），足够个人日常使用。
