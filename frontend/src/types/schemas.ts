/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

export const StoryStepSchema = z.object({
  title: z.string().trim().max(80, 'Title must not exceed 80 characters').optional().or(z.literal('')),
  story: z.string().min(20, 'Please write at least 20 characters of your story outline').max(3000, 'Story outline cannot exceed 3000 characters'),
  inputLanguage: z.enum(['english', 'roman_urdu', 'urdu_script']),
});

export type StoryStepValues = z.infer<typeof StoryStepSchema>;

export const SettingsStepSchema = z.object({
  pageCount: z.number().int().min(1, 'Minimum 1 page').max(5, 'Maximum 5 pages'),
  panelsPerPage: z.array(z.number().int().min(2, 'Min 2 panels per page').max(6, 'Max 6 panels per page')),
  genre: z.enum([
    'Horror',
    'Fantasy',
    'Adventure',
    'Comedy',
    'Drama',
    'Educational',
    'Science fiction'
  ]),
  artStyle: z.enum([
    'Western comic',
    'Anime/manga',
    'Cartoon',
    'Watercolor',
    'Semi-realistic'
  ]),
  dialogueLanguage: z.enum(['english', 'roman_urdu', 'urdu_script']),
  readingDirection: z.enum(['ltr', 'rtl']),
}).refine(data => data.panelsPerPage.length === data.pageCount, {
  message: 'Choose a panel count for every page', path: ['panelsPerPage'],
});

export type SettingsStepValues = z.infer<typeof SettingsStepSchema>;

export const CharacterSchema = z.object({
  name: z.string().trim().min(2, 'Name is required (at least 2 characters)').max(50),
  role: z.enum(['protagonist', 'antagonist', 'supporting']),
  appearance: z.string().trim().min(5, 'Appearance details required (min 5 chars)'),
  hair: z.string().trim().optional(),
  eyes: z.string().trim().optional(),
  clothing: z.string().trim().optional(),
  distinctiveFeatures: z.string().trim().optional(),
  personality: z.string().trim().optional(),
  abilities: z.string().trim().optional(),
  referenceImageIds: z.array(z.string()).default([]),
});

export type CharacterFormValues = z.infer<typeof CharacterSchema>;

export const LoginSchema = z.object({
  email: z.string().email('Please enter a valid university or personal email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const SignUpSchema = z.object({
  displayName: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string().min(6, 'Confirm password must match'),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});
