/**
 * Facts for the security scan of a Linux server, and the commands Laramac never passes on, whoever
 * suggested them.
 */

/** More facts about safety than the check-up needs. Fixed, and it only reads. */
export const SECURITY_COMMAND = [
  "echo '#kernel'; uname -r",
  "echo '#sshd-effective'; (sshd -T 2>/dev/null || grep -hvE '^[[:space:]]*(#|$)' /etc/ssh/sshd_config 2>/dev/null) | grep -iE '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries|x11forwarding|allowtcpforwarding|allowusers|allowgroups|logingracetime) ' | head -20",
  "echo '#people-with-a-shell'; awk -F: '$7 !~ /(nologin|false|sync|halt|shutdown)$/ {print $1\" uid=\"$3}' /etc/passwd 2>/dev/null | head -30",
  "echo '#can-use-sudo'; getent group sudo wheel admin 2>/dev/null",
  "echo '#keys-per-account'; for f in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do [ -r \"$f\" ] && echo \"$f $(grep -cvE '^[[:space:]]*(#|$)' \"$f\")\"; done",
  "echo '#automatic-updates'; cat /etc/apt/apt.conf.d/20auto-upgrades 2>/dev/null; systemctl is-enabled unattended-upgrades dnf-automatic.timer 2>/dev/null",
  "echo '#firewall-rules'; (ufw status 2>/dev/null || firewall-cmd --list-all 2>/dev/null) | head -40",
  "echo '#listening-programs'; ss -tlnp 2>/dev/null | awk 'NR>1 {print $4, $6}' | head -40",
  "echo '#web-servers'; (nginx -v 2>&1; apache2 -v 2>/dev/null | head -1; httpd -v 2>/dev/null | head -1) | grep -v 'not found'; grep -rhE '^[[:space:]]*(server_tokens|ServerTokens|ServerSignature|autoindex|ssl_protocols|SSLProtocol)' /etc/nginx /etc/apache2 /etc/httpd 2>/dev/null | sort | uniq -c | head -20",
  "echo '#databases'; grep -rhE '^[[:space:]]*(bind-address|listen_addresses|bind|protected-mode|requirepass)' /etc/mysql /etc/postgresql /etc/redis /etc/my.cnf 2>/dev/null | head -12",
  "echo '#containers'; docker ps --format '{{.Image}} {{.Ports}} {{.Status}}' 2>/dev/null | head -20",
  "echo '#anyone-can-write-in-the-web-folder'; find /var/www -xdev -maxdepth 5 -perm -0002 ! -type l 2>/dev/null | head -15",
  "echo '#unusual-root-programs'; find /usr/local /opt /home /tmp /var/tmp -xdev -maxdepth 5 -perm -4000 -type f 2>/dev/null | head -15",
  "echo '#jobs'; ls /etc/cron.d 2>/dev/null | head -20; systemctl list-timers --no-pager --no-legend 2>/dev/null | awk '{print $(NF-1)}' | head -15",
  "echo '#signins-that-failed'; (journalctl -u ssh -u sshd --since '-24 hours' --no-pager 2>/dev/null | grep -c 'Failed password'); last -n 5 -w 2>/dev/null | head -6",
  "echo '#backups-seen'; ls -d /var/backups /backup* /root/backup* /home/*/backup* 2>/dev/null; command -v restic borg rclone duplicity 2>/dev/null",
  "echo '#end'"
].join('; ')


/** Commands that are never passed on, whoever suggested them. */
export const NEVER = /\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\*)|\bmkfs|\bdd\s+if=|:\(\)\s*\{|(curl|wget)[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b|\biwr\b.*\|\s*iex|chmod\s+(-R\s+)?777|\bformat\s+[a-z]:/i
