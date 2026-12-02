using DCEMS.Shared.Entities;

namespace DCEMS.Shared.Services;

public record EmailSendResult(bool Success, int RecipientCount, string Message);

public record AlertEmailPayload(
    string SensorName,
    string Location,
    string SerialPort,
    string AlertType,
    string Severity,
    double Value,
    double Threshold,
    double CurrentTemperature,
    double CurrentHumidity,
    DateTime TimestampUtc);

public interface IEmailNotificationService
{
    Task<EmailSendResult> SendAlertEmailAsync(
        EmailSettings settings,
        IReadOnlyList<EmailRecipient> recipients,
        AlertEmailPayload payload,
        CancellationToken cancellationToken = default);

    Task<EmailSendResult> SendTestEmailAsync(
        EmailSettings settings,
        IReadOnlyList<string> recipientEmails,
        CancellationToken cancellationToken = default);
}
