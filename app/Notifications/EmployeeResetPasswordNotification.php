<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class EmployeeResetPasswordNotification extends Notification
{
    use Queueable;

    public function __construct(public string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $email = rawurlencode($notifiable->getEmailForPasswordReset());
        $url = url('/reset-password/'.rawurlencode($this->token).'?email='.$email);
        $broker = (string) config('auth.defaults.passwords');

        return (new MailMessage)
            ->subject('Atur ulang password Swara Karyawan')
            ->view('mail.employee-password-reset', [
                'firstName' => $notifiable->first_name,
                'resetUrl' => $url,
                'expiresInMinutes' => (int) config("auth.passwords.{$broker}.expire", 60),
            ]);
    }
}
