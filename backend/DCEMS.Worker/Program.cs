using DCEMS.Shared;
using DCEMS.Shared.Services;
using DCEMS.Worker;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

var builder = Host.CreateApplicationBuilder(args);

// Add Database Context
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection"),
        b => b.MigrationsAssembly("DCEMS.Api")));

// Add Email Notification Service
builder.Services.AddSingleton<IEmailNotificationService, SmtpEmailNotificationService>();

// Add Hosted Service
builder.Services.AddHostedService<Worker>();

var host = builder.Build();
host.Run();
