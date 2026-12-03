# Per-device routing baseline

The image includes `pbr` and `luci-app-pbr`. The initial PBR configuration is deliberately disabled until the WireGuard/OpenVPN interfaces are configured on the router.

## Required behavior
- `strict_enforcement=0`: do not drop a device's traffic just because its selected VPN interface is down; allow the main routing table (WAN) to be used.
- `ipv6_enabled=1`: include IPv6 policy processing so IPv6 does not silently bypass IPv4-only policy rules.
- `resolver_set=none`: this first version uses device/MAC and IP policies, not domain policies; it avoids requiring dnsmasq-full solely for domain sets.

## After VPN interfaces exist
1. Create the WireGuard network interface (for example `wg_vds`).
2. Create the OpenVPN tunnel device and a corresponding network interface (for example `ovpn`).
3. Confirm both interfaces are listed as supported PBR interfaces.
4. Enable PBR from LuCI and create a policy per device using its LAN IP or MAC address, selecting `wg_vds`, `ovpn`, or `wan`.
5. Verify actual routing and the WAN fallback with each tunnel stopped.

Do not assume the policy is working from the UI alone. Check `service pbr status`, `ip rule show`, and the device's observed public IP.

## Notes
PBR's own LuCI page is included as the functional first-stage management UI. A unified VPN Fusion-style dashboard remains a separate development task.
