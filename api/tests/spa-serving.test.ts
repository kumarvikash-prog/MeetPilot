import { describe, it, expect } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import app from '../src/index.js';

const webDistAssetsPath = path.resolve(__dirname, '../../web/dist/assets');

describe('Two-Service Architecture: SPA & API Serving', () => {
  describe('Frontend SPA Serving & Fallback', () => {
    it('serves the React frontend index.html on GET /', async () => {
      const res = await request(app).get('/');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('<div id="root"></div>');
      expect(res.text).toContain('<title>MeetPilot</title>');
    });

    it('serves the SPA index.html on GET /login (client-side route)', async () => {
      const res = await request(app).get('/login');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('<div id="root"></div>');
    });

    it('serves the SPA index.html on deep client-side routes such as GET /team', async () => {
      const res = await request(app).get('/team');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('<div id="root"></div>');
    });

    it('serves static assets correctly with appropriate content-type headers', async () => {
      if (!fs.existsSync(webDistAssetsPath)) {
        return;
      }
      const assetFiles = fs.readdirSync(webDistAssetsPath);
      const jsAsset = assetFiles.find((f) => f.endsWith('.js'));
      const cssAsset = assetFiles.find((f) => f.endsWith('.css'));

      if (jsAsset) {
        const res = await request(app).get(`/assets/${jsAsset}`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/javascript/);
      }

      if (cssAsset) {
        const res = await request(app).get(`/assets/${cssAsset}`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/text\/css/);
      }
    });

    it('returns JSON 404 on unmatched non-GET requests to non-API paths', async () => {
      const res = await request(app).post('/login').send({ foo: 'bar' });

      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'Not found',
        },
      });
    });
  });

  describe('Health Endpoints (Preserved)', () => {
    it('returns JSON status from GET /health', async () => {
      const res = await request(app).get('/health');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ status: 'ok', service: 'meetpilot-api' });
    });

    it('returns JSON status from GET /api/health', async () => {
      const res = await request(app).get('/api/health');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ status: 'ok', service: 'meetpilot-api' });
    });
  });

  describe('API Routing & Error Isolation', () => {
    it('routes known API endpoints without interference from SPA fallback', async () => {
      // POST with empty payload triggers schema validation in authRouter, returning 400 JSON
      const res = await request(app).post('/api/v1/auth/register').send({});

      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.error).toHaveProperty('code', 'VALIDATION_ERROR');
    });

    it('returns JSON 404 (not HTML) for unknown /api/* GET routes', async () => {
      const res = await request(app).get('/api/v1/unknown-endpoint');

      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'API endpoint not found',
        },
      });
      // Crucial: Must never return the HTML SPA
      expect(res.text).not.toContain('<!doctype html>');
    });

    it('returns JSON 404 (not HTML) for unknown /api/* POST routes', async () => {
      const res = await request(app).post('/api/nonexistent').send({ test: true });

      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'API endpoint not found',
        },
      });
      expect(res.text).not.toContain('<!doctype html>');
    });

    it('returns JSON 404 for bare GET /api', async () => {
      const res = await request(app).get('/api');

      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'API endpoint not found',
        },
      });
    });
  });
});
