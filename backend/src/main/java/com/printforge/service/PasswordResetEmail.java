package com.printforge.service;

/**
 * A password reset link to email. Published by {@link PasswordResetService} inside the transaction
 * that saved the token, and sent by {@link PasswordResetMailer} in the background once it commits.
 */
public record PasswordResetEmail(String email, String name, String link, int validMinutes) { }
