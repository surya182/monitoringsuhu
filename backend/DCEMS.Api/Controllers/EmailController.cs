using System.Net.Mail;
using DCEMS.Shared;
using DCEMS.Shared.Entities;
using DCEMS.Shared.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DCEMS.Api.Controllers;

public record EmailSettingsResponse(
    int Id,
    bool IsEnabled,
    string SmtpHost,
    int SmtpPort,
    bool UseSsl,
    bool UseAuthentication,
    string? SmtpUsername,
    bool HasPassword,
    string SenderEmail,
    string SenderName,
    int CooldownMinutes,
    bool NotifyOnWarning,
    bool NotifyOnCritical,
    DateTime UpdatedAt);

public record UpdateEmailSettingsRequest(
    bool IsEnabled,
    string SmtpHost,
    int SmtpPort,
    bool UseSsl,
    bool UseAuthentication,
    string? SmtpUsername,
    string? SmtpPassword,
    bool ClearPassword,
    string SenderEmail,
    string SenderName,
    int CooldownMinutes,
    bool NotifyOnWarning,
    bool NotifyOnCritical);

public record SendTestEmailRequest(
    string? TestRecipient,
    string? SmtpHost = null,
    int? SmtpPort = null,
    bool? UseSsl = null,
    bool? UseAuthentication = null,
    string? SmtpUsername = null,
    string? SmtpPassword = null,
    string? SenderEmail = null,
    string? SenderName = null);

public record UpsertEmailRecipientRequest(
    string Name,
    string Email,
    bool IsActive = true);

[ApiController]
[Route("api/[controller]")]
public class EmailController(
    ApplicationDbContext dbContext,
    IEmailNotificationService emailService) : ControllerBase
{
    // GET: api/email/settings
    [HttpGet("settings")]
    public async Task<ActionResult<EmailSettingsResponse>> GetSettings(CancellationToken cancellationToken)
    {
        var settings = await dbContext.EmailSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (settings == null)
        {
            return Ok(ToResponse(new EmailSettings()));
        }

        return Ok(ToResponse(settings));
    }

    // PUT: api/email/settings
    [HttpPut("settings")]
    public async Task<ActionResult<EmailSettingsResponse>> UpdateSettings(
        UpdateEmailSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var smtpHost = (request.SmtpHost ?? string.Empty).Trim();
        var senderEmail = (request.SenderEmail ?? string.Empty).Trim();
        var senderName = string.IsNullOrWhiteSpace(request.SenderName)
            ? "DCEMS Monitoring System"
            : request.SenderName.Trim();

        if (request.SmtpPort is < 1 or > 65535)
        {
            return BadRequest("SMTP Port harus berada di antara 1 sampai 65535.");
        }

        if (request.CooldownMinutes is < 0 or > 1440)
        {
            return BadRequest("Cooldown notifikasi harus berada di antara 0 sampai 1440 menit.");
        }

        if (!string.IsNullOrWhiteSpace(senderEmail) && !IsValidEmail(senderEmail))
        {
            return BadRequest("Format alamat email pengirim (Sender Email) tidak valid.");
        }

        if (request.IsEnabled)
        {
            if (string.IsNullOrWhiteSpace(smtpHost))
            {
                return BadRequest("SMTP Host wajib diisi saat notifikasi email diaktifkan.");
            }

            if (string.IsNullOrWhiteSpace(senderEmail))
            {
                return BadRequest("Email pengirim (Sender Email) wajib diisi saat notifikasi email diaktifkan.");
            }
        }

        var settings = await dbContext.EmailSettings
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (settings == null)
        {
            settings = new EmailSettings();
            dbContext.EmailSettings.Add(settings);
        }

        settings.IsEnabled = request.IsEnabled;
        settings.SmtpHost = smtpHost;
        settings.SmtpPort = request.SmtpPort;
        settings.UseSsl = request.UseSsl;
        settings.UseAuthentication = request.UseAuthentication;
        settings.SmtpUsername = string.IsNullOrWhiteSpace(request.SmtpUsername)
            ? null
            : request.SmtpUsername.Trim();

        if (request.ClearPassword)
        {
            settings.SmtpPassword = null;
        }
        else if (!string.IsNullOrEmpty(request.SmtpPassword))
        {
            settings.SmtpPassword = request.SmtpPassword;
        }

        settings.SenderEmail = senderEmail;
        settings.SenderName = senderName;
        settings.CooldownMinutes = request.CooldownMinutes;
        settings.NotifyOnWarning = request.NotifyOnWarning;
        settings.NotifyOnCritical = request.NotifyOnCritical;
        settings.UpdatedAt = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);
        return Ok(ToResponse(settings));
    }

    // POST: api/email/test
    [HttpPost("test")]
    public async Task<ActionResult<EmailSendResult>> SendTestEmail(
        SendTestEmailRequest request,
        CancellationToken cancellationToken)
    {
        var savedSettings = await dbContext.EmailSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        var effectiveSettings = new EmailSettings
        {
            IsEnabled = true,
            SmtpHost = !string.IsNullOrWhiteSpace(request.SmtpHost)
                ? request.SmtpHost.Trim()
                : savedSettings?.SmtpHost ?? string.Empty,
            SmtpPort = request.SmtpPort ?? savedSettings?.SmtpPort ?? 25,
            UseSsl = request.UseSsl ?? savedSettings?.UseSsl ?? false,
            UseAuthentication = request.UseAuthentication ?? savedSettings?.UseAuthentication ?? false,
            SmtpUsername = request.SmtpUsername != null
                ? request.SmtpUsername.Trim()
                : savedSettings?.SmtpUsername,
            SmtpPassword = !string.IsNullOrEmpty(request.SmtpPassword)
                ? request.SmtpPassword
                : savedSettings?.SmtpPassword,
            SenderEmail = !string.IsNullOrWhiteSpace(request.SenderEmail)
                ? request.SenderEmail.Trim()
                : savedSettings?.SenderEmail ?? string.Empty,
            SenderName = !string.IsNullOrWhiteSpace(request.SenderName)
                ? request.SenderName.Trim()
                : savedSettings?.SenderName ?? "DCEMS Monitoring System"
        };

        List<string> targetEmails;
        if (!string.IsNullOrWhiteSpace(request.TestRecipient))
        {
            var email = request.TestRecipient.Trim();
            if (!IsValidEmail(email))
            {
                return BadRequest(new EmailSendResult(false, 0, "Format alamat email tujuan uji coba tidak valid."));
            }
            targetEmails = [email];
        }
        else
        {
            targetEmails = await dbContext.EmailRecipients
                .AsNoTracking()
                .Where(r => r.IsActive)
                .Select(r => r.Email)
                .ToListAsync(cancellationToken);

            if (targetEmails.Count == 0)
            {
                return BadRequest(new EmailSendResult(
                    false,
                    0,
                    "Masukkan alamat email uji coba atau daftarkan minimal satu penerima email aktif terlebih dahulu."));
            }
        }

        var result = await emailService.SendTestEmailAsync(effectiveSettings, targetEmails, cancellationToken);
        if (!result.Success)
        {
            return BadRequest(result);
        }

        return Ok(result);
    }

    // GET: api/email/recipients
    [HttpGet("recipients")]
    public async Task<ActionResult<IEnumerable<EmailRecipient>>> GetRecipients(CancellationToken cancellationToken)
    {
        var recipients = await dbContext.EmailRecipients
            .AsNoTracking()
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync(cancellationToken);

        return Ok(recipients);
    }

    // POST: api/email/recipients
    [HttpPost("recipients")]
    public async Task<ActionResult<EmailRecipient>> CreateRecipient(
        UpsertEmailRecipientRequest request,
        CancellationToken cancellationToken)
    {
        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
        var name = (request.Name ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(email) || !IsValidEmail(email))
        {
            return BadRequest("Alamat email tidak valid.");
        }

        var exists = await dbContext.EmailRecipients
            .AnyAsync(r => r.Email.ToLower() == email, cancellationToken);

        if (exists)
        {
            return Conflict("Alamat email tersebut sudah terdaftar di sistem.");
        }

        var recipient = new EmailRecipient
        {
            Id = Guid.NewGuid(),
            Name = string.IsNullOrWhiteSpace(name) ? email.Split('@')[0] : name,
            Email = email,
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        dbContext.EmailRecipients.Add(recipient);
        await dbContext.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetRecipients), new { id = recipient.Id }, recipient);
    }

    // PUT: api/email/recipients/{id}
    [HttpPut("recipients/{id:guid}")]
    public async Task<ActionResult<EmailRecipient>> UpdateRecipient(
        Guid id,
        UpsertEmailRecipientRequest request,
        CancellationToken cancellationToken)
    {
        var recipient = await dbContext.EmailRecipients.FindAsync([id], cancellationToken);
        if (recipient == null)
        {
            return NotFound();
        }

        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
        var name = (request.Name ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(email) || !IsValidEmail(email))
        {
            return BadRequest("Alamat email tidak valid.");
        }

        var duplicate = await dbContext.EmailRecipients
            .AnyAsync(r => r.Id != id && r.Email.ToLower() == email, cancellationToken);

        if (duplicate)
        {
            return Conflict("Alamat email tersebut sudah digunakan oleh penerima lain.");
        }

        recipient.Name = string.IsNullOrWhiteSpace(name) ? email.Split('@')[0] : name;
        recipient.Email = email;
        recipient.IsActive = request.IsActive;

        await dbContext.SaveChangesAsync(cancellationToken);
        return Ok(recipient);
    }

    // DELETE: api/email/recipients/{id}
    [HttpDelete("recipients/{id:guid}")]
    public async Task<IActionResult> DeleteRecipient(Guid id, CancellationToken cancellationToken)
    {
        var recipient = await dbContext.EmailRecipients.FindAsync([id], cancellationToken);
        if (recipient == null)
        {
            return NotFound();
        }

        dbContext.EmailRecipients.Remove(recipient);
        await dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private static bool IsValidEmail(string email)
    {
        if (!MailAddress.TryCreate(email, out var parsed))
        {
            return false;
        }

        return string.Equals(parsed.Address, email, StringComparison.OrdinalIgnoreCase)
            && email.Contains('@')
            && !email.EndsWith('.');
    }

    private static EmailSettingsResponse ToResponse(EmailSettings settings) =>
        new(
            settings.Id,
            settings.IsEnabled,
            settings.SmtpHost,
            settings.SmtpPort,
            settings.UseSsl,
            settings.UseAuthentication,
            settings.SmtpUsername,
            !string.IsNullOrEmpty(settings.SmtpPassword),
            settings.SenderEmail,
            settings.SenderName,
            settings.CooldownMinutes,
            settings.NotifyOnWarning,
            settings.NotifyOnCritical,
            settings.UpdatedAt);
}
