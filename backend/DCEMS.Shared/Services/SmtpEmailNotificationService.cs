using System.Globalization;
using System.Net;
using System.Net.Mail;
using System.Text;
using DCEMS.Shared.Entities;
using Microsoft.Extensions.Logging;

namespace DCEMS.Shared.Services;

public class SmtpEmailNotificationService(ILogger<SmtpEmailNotificationService> logger) : IEmailNotificationService
{
    private static readonly TimeSpan WitaOffset = TimeSpan.FromHours(8);

    public async Task<EmailSendResult> SendAlertEmailAsync(
        EmailSettings settings,
        IReadOnlyList<EmailRecipient> recipients,
        AlertEmailPayload payload,
        CancellationToken cancellationToken = default)
    {
        var activeEmails = recipients
            .Where(r => r.IsActive && !string.IsNullOrWhiteSpace(r.Email))
            .Select(r => r.Email.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (activeEmails.Count == 0)
        {
            return new EmailSendResult(false, 0, "Tidak ada alamat email penerima aktif yang terdaftar.");
        }

        var isTemp = string.Equals(payload.AlertType, "TEMPERATURE", StringComparison.OrdinalIgnoreCase);
        var metricLabel = isTemp ? "Suhu" : "Kelembapan";
        var unit = isTemp ? "°C" : "% RH";
        var severity = string.IsNullOrWhiteSpace(payload.Severity) ? "WARNING" : payload.Severity.ToUpperInvariant();
        var formattedValue = payload.Value.ToString("F1", CultureInfo.InvariantCulture);
        var formattedThreshold = payload.Threshold.ToString("F1", CultureInfo.InvariantCulture);
        var timestampWita = payload.TimestampUtc.Add(WitaOffset).ToString("dd MMM yyyy HH:mm:ss", CultureInfo.InvariantCulture) + " WITA";

        var subject = $"[DCEMS {severity}] {metricLabel} Melebihi Batas - {payload.SensorName} ({formattedValue}{unit})";
        var htmlBody = BuildAlertHtml(payload, metricLabel, unit, severity, formattedValue, formattedThreshold, timestampWita);

        return await SendEmailCoreAsync(settings, activeEmails, subject, htmlBody, cancellationToken);
    }

    public async Task<EmailSendResult> SendTestEmailAsync(
        EmailSettings settings,
        IReadOnlyList<string> recipientEmails,
        CancellationToken cancellationToken = default)
    {
        var validEmails = recipientEmails
            .Where(e => !string.IsNullOrWhiteSpace(e))
            .Select(e => e.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (validEmails.Count == 0)
        {
            return new EmailSendResult(false, 0, "Tidak ada alamat email tujuan untuk pengujian.");
        }

        var nowUtc = DateTime.UtcNow;
        var timestampWita = nowUtc.Add(WitaOffset).ToString("dd MMM yyyy HH:mm:ss", CultureInfo.InvariantCulture) + " WITA";
        var subject = "[DCEMS] Uji Koneksi Notifikasi Email (Local SMTP)";
        var htmlBody = BuildTestHtml(settings, timestampWita);

        return await SendEmailCoreAsync(settings, validEmails, subject, htmlBody, cancellationToken);
    }

    private async Task<EmailSendResult> SendEmailCoreAsync(
        EmailSettings settings,
        IReadOnlyList<string> recipientEmails,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.SmtpHost))
        {
            return new EmailSendResult(false, 0, "SMTP Host belum dikonfigurasi.");
        }

        if (settings.SmtpPort is < 1 or > 65535)
        {
            return new EmailSendResult(false, 0, $"SMTP Port tidak valid ({settings.SmtpPort}).");
        }

        if (string.IsNullOrWhiteSpace(settings.SenderEmail) || !MailAddress.TryCreate(settings.SenderEmail.Trim(), out _))
        {
            return new EmailSendResult(false, 0, "Alamat email pengirim (Sender Email) tidak valid.");
        }

        var validRecipients = new List<MailAddress>();
        foreach (var email in recipientEmails)
        {
            if (MailAddress.TryCreate(email, out var parsed))
            {
                validRecipients.Add(parsed);
            }
            else
            {
                logger.LogWarning("Skipping invalid email recipient address: {Email}", email);
            }
        }

        if (validRecipients.Count == 0)
        {
            return new EmailSendResult(false, 0, "Tidak ada alamat email penerima yang valid.");
        }

        try
        {
            var senderName = string.IsNullOrWhiteSpace(settings.SenderName)
                ? "DCEMS Monitoring System"
                : settings.SenderName.Trim();

            using var message = new MailMessage
            {
                From = new MailAddress(settings.SenderEmail.Trim(), senderName, Encoding.UTF8),
                Subject = subject,
                SubjectEncoding = Encoding.UTF8,
                Body = htmlBody,
                BodyEncoding = Encoding.UTF8,
                IsBodyHtml = true
            };

            foreach (var recipient in validRecipients)
            {
                message.To.Add(recipient);
            }

            using var client = new SmtpClient(settings.SmtpHost.Trim(), settings.SmtpPort)
            {
                DeliveryMethod = SmtpDeliveryMethod.Network,
                EnableSsl = settings.UseSsl,
                Timeout = 10000
            };

            if (settings.UseAuthentication && !string.IsNullOrWhiteSpace(settings.SmtpUsername))
            {
                client.UseDefaultCredentials = false;
                client.Credentials = new NetworkCredential(
                    settings.SmtpUsername.Trim(),
                    settings.SmtpPassword ?? string.Empty);
            }
            else
            {
                client.UseDefaultCredentials = false;
                client.Credentials = null;
            }

            await client.SendMailAsync(message, cancellationToken);

            logger.LogInformation(
                "SMTP email sent via {Host}:{Port} to {Count} recipient(s). Subject: {Subject}",
                settings.SmtpHost, settings.SmtpPort, validRecipients.Count, subject);

            return new EmailSendResult(
                true,
                validRecipients.Count,
                $"Email berhasil dikirim ke {validRecipients.Count} penerima melalui {settings.SmtpHost}:{settings.SmtpPort}.");
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (SmtpException ex)
        {
            logger.LogError(ex, "SMTP error sending email via {Host}:{Port}: {Message}", settings.SmtpHost, settings.SmtpPort, ex.Message);
            var detail = ex.InnerException?.Message is { Length: > 0 } inner
                ? $"{ex.Message} ({inner})"
                : ex.Message;
            return new EmailSendResult(false, 0, $"Gagal mengirim email melalui SMTP {settings.SmtpHost}:{settings.SmtpPort}: {detail}");
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Unexpected error sending email via {Host}:{Port}", settings.SmtpHost, settings.SmtpPort);
            return new EmailSendResult(false, 0, $"Terjadi kesalahan saat mengirim email: {ex.Message}");
        }
    }

    private static string BuildAlertHtml(
        AlertEmailPayload payload,
        string metricLabel,
        string unit,
        string severity,
        string formattedValue,
        string formattedThreshold,
        string timestampWita)
    {
        var isCritical = string.Equals(severity, "CRITICAL", StringComparison.OrdinalIgnoreCase);
        var accentBg = isCritical ? "#dc2626" : "#d97706";
        var badgeBg = isCritical ? "#fee2e2" : "#fef3c7";
        var badgeText = isCritical ? "#991b1b" : "#92400e";
        var currentTemp = payload.CurrentTemperature.ToString("F1", CultureInfo.InvariantCulture);
        var currentHum = payload.CurrentHumidity.ToString("F1", CultureInfo.InvariantCulture);
        var safeSensor = WebUtility.HtmlEncode(payload.SensorName);
        var safeLocation = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(payload.Location) ? "DRC Server Room" : payload.Location);
        var safePort = WebUtility.HtmlEncode(payload.SerialPort);

        return $"""
            <!DOCTYPE html>
            <html lang="id">
            <head><meta charset="utf-8" /></head>
            <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
              <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
                <div style="background:{accentBg};padding:20px 24px;color:#ffffff;">
                  <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">DCEMS — Data Center Environmental Monitoring</div>
                  <h2 style="margin:6px 0 0 0;font-size:20px;font-weight:700;">Peringatan Ambang Batas {metricLabel} ({severity})</h2>
                </div>
                <div style="padding:24px;">
                  <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:{badgeBg};color:{badgeText};font-size:12px;font-weight:700;margin-bottom:16px;">
                    SEVERITY: {severity}
                  </div>
                  <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
                    Sistem mendeteksi pembacaan <strong>{metricLabel}</strong> pada sensor <strong>{safeSensor}</strong> telah mencapai atau melebihi ambang batas yang ditentukan.
                  </p>
                  <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;width:42%;">Sensor</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600;">{safeSensor}</td>
                    </tr>
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Lokasi / Port</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;">{safeLocation} ({safePort})</td>
                    </tr>
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Nilai Terdeteksi ({metricLabel})</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:700;color:{accentBg};">{formattedValue}{unit}</td>
                    </tr>
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Ambang Batas (Threshold)</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600;">{formattedThreshold}{unit}</td>
                    </tr>
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Kondisi Terkini</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;">Suhu: <strong>{currentTemp}°C</strong> &nbsp;|&nbsp; Kelembapan: <strong>{currentHum}% RH</strong></td>
                    </tr>
                    <tr>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Waktu Kejadian</td>
                      <td style="padding:10px 12px;border:1px solid #e2e8f0;">{timestampWita}</td>
                    </tr>
                  </table>
                  <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
                    Mohon segera periksa kondisi ruang Data Center / DRC terkait. Email ini dikirim secara otomatis oleh layanan monitoring DCEMS melalui server SMTP lokal kantor.
                  </p>
                </div>
              </div>
            </body>
            </html>
            """;
    }

    private static string BuildTestHtml(EmailSettings settings, string timestampWita)
    {
        var safeHost = WebUtility.HtmlEncode(settings.SmtpHost.Trim());
        var safeSender = WebUtility.HtmlEncode(settings.SenderEmail.Trim());
        var sslText = settings.UseSsl ? "Aktif (TLS/SSL)" : "Nonaktif (Plain LAN)";
        var authText = settings.UseAuthentication ? "Aktif (Username & Password)" : "Tanpa Autentikasi (Anonymous Relay)";

        return $"""
            <!DOCTYPE html>
            <html lang="id">
            <head><meta charset="utf-8" /></head>
            <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
              <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
                <div style="background:#4f46e5;padding:20px 24px;color:#ffffff;">
                  <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">DCEMS — Uji Konfigurasi Email</div>
                  <h2 style="margin:6px 0 0 0;font-size:18px;font-weight:700;">Koneksi Local SMTP Berhasil</h2>
                </div>
                <div style="padding:24px;font-size:14px;line-height:1.6;color:#334155;">
                  <p style="margin:0 0 16px 0;">
                    Email ini dikirim untuk memverifikasi bahwa konfigurasi server SMTP lokal kantor pada <strong>DCEMS</strong> telah berfungsi dengan baik.
                  </p>
                  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
                    <tr>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;width:42%;">SMTP Server</td>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;font-family:monospace;">{safeHost}:{settings.SmtpPort}</td>
                    </tr>
                    <tr>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Pengirim</td>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;">{safeSender}</td>
                    </tr>
                    <tr>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Enkripsi</td>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;">{sslText}</td>
                    </tr>
                    <tr>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Autentikasi</td>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;">{authText}</td>
                    </tr>
                    <tr>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;color:#64748b;">Waktu Uji</td>
                      <td style="padding:8px 12px;border:1px solid #e2e8f0;">{timestampWita}</td>
                    </tr>
                  </table>
                  <p style="margin:0;font-size:12px;color:#64748b;">
                    Jika Anda menerima email ini, maka notifikasi alert suhu &amp; kelembapan siap dikirim ke alamat email terdaftar saat threshold tercapai.
                  </p>
                </div>
              </div>
            </body>
            </html>
            """;
    }
}
