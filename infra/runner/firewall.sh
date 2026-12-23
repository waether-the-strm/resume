#!/usr/bin/env bash
# Keeps the runners' bridges (strm-run1, strm-run2, ...) off everything but the internet.
# A job runs whatever a branch holds and whatever a dependency's install script does, so it must
# not reach the host's own services, the tailnet, or anything on the server's private addresses.
# ufw does not see what Docker forwards, so the rules go into DOCKER-USER (forwarded traffic) and
# INPUT (traffic to the host itself). DNS needs neither: Docker's embedded resolver answers inside
# the container and asks upstream from the host.
#
# Run as root after Docker starts (strm-runner-firewall.service). Safe to run again.
set -euo pipefail

bridges="strm-run+"
chain="STRM-RUNNER"
blocked=(
  10.0.0.0/8
  172.16.0.0/12
  192.168.0.0/16
  100.64.0.0/10 # Tailscale and carrier-grade NAT
  169.254.0.0/16 # link-local, cloud metadata
  127.0.0.0/8
  224.0.0.0/4
)

iptables -N "$chain" 2>/dev/null || iptables -F "$chain"
iptables -A "$chain" -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for range in "${blocked[@]}"; do
  iptables -A "$chain" -d "$range" -j DROP
done
# The host's public addresses too: a service bound to 0.0.0.0 answers on them.
for address in $(hostname -I); do
  case "$address" in *:*) continue ;; esac
  iptables -A "$chain" -d "$address" -j DROP
done
iptables -A "$chain" -j RETURN

iptables -C DOCKER-USER -i "$bridges" -j "$chain" 2>/dev/null ||
  iptables -I DOCKER-USER -i "$bridges" -j "$chain"
iptables -C INPUT -i "$bridges" -j DROP 2>/dev/null ||
  iptables -I INPUT -i "$bridges" -j DROP

echo "strm-runner firewall: $(iptables -S "$chain" | wc -l) rules in $chain"
