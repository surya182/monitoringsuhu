using DCEMS.Shared.Entities;

namespace DCEMS.Shared.Services;

public static class AlertNotificationPolicy
{
    public static bool ShouldSendEmail(
        EmailSettings? settings,
        string severity,
        DateTime nowUtc,
        DateTime? lastSentUtc,
        string? lastSentSeverity)
    {
        if (settings is not { IsEnabled: true })
        {
            return false;
        }

        if (string.IsNullOrWhiteSpace(settings.SmtpHost) || string.IsNullOrWhiteSpace(settings.SenderEmail))
        {
            return false;
        }

        var normalizedSeverity = severity.Trim().ToUpperInvariant();
        var severityAllowed = normalizedSeverity switch
        {
            "CRITICAL" => settings.NotifyOnCritical,
            "WARNING" => settings.NotifyOnWarning,
            _ => false
        };

        if (!severityAllowed)
        {
            return false;
        }

        if (!lastSentUtc.HasValue)
        {
            return true;
        }

        // Always notify immediately on escalation from WARNING to CRITICAL
        if (string.Equals(normalizedSeverity, "CRITICAL", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(lastSentSeverity, "CRITICAL", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        var cooldownMinutes = Math.Max(0, settings.CooldownMinutes);
        if (cooldownMinutes == 0)
        {
            return true;
        }

        return (nowUtc - lastSentUtc.Value) >= TimeSpan.FromMinutes(cooldownMinutes);
    }
}
