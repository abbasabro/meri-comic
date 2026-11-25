import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AuthView } from './AuthView';
import { validateNewPassword } from './authValidation';

describe('password recovery view', () => {
  it('renders the dedicated reset-password screen', () => {
    const markup = renderToStaticMarkup(<AuthView recoveryMode onSuccess={() => undefined} />);
    expect(markup).toContain('Choose a New Password');
    expect(markup).toContain('Confirm New Password');
  });

  it('rejects mismatched passwords', () => {
    expect(validateNewPassword('secret1', 'secret2')).toBe('Passwords do not match');
  });
});
