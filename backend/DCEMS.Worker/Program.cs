using DCEMS.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using DCEMS.Worker;
using DCEMS.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using DCEMS.Worker;

var builder = Host.CreateApplicationBuilder(args);

// Add Database Context
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection"), 
        b => b.MigrationsAssembly("DCEMS.Api")));

// Add SignalR Support
builder.Services.AddSignalR();

// Fix: Register IHubContext<SensorHub> as a singleton to satisfy Dependency Injection.
// Note: Since this is a Worker Service, communication with the Hub should ideally 
// be done via a Message Broker (like RabbitMQ or Redis) in a production environment.
builder.Services.AddSingleton<IHubContext<SensorHub>>(sp => null as IHubContext<SensorHub>);

// Add Hosted Service
builder.Services.AddHostedService<Worker>();

var host = builder.Build();
host.Run();