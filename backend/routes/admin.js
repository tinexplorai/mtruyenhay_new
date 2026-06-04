const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync, paginate, buildPaginationResponse } = require('../utils/helpers');
const CrawlLog = require('../models/CrawlLog');
const Story = require('../models/Story');
const Chapter = require('../models/Chapter');
const User = require('../models/User');
const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// ─── Active crawl process tracker ───
const activeCrawls = new Map(); // crawlLogId → { process, logOutput }

// GET /api/admin/crawl-logs - List crawl logs with pagination
router.get(
  '/crawl-logs',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { page = 1, limit = 20, status, source } = req.query;
    const skip = (page - 1) * limit;
    const filter = {};
    if (status) filter.status = status;
    if (source) filter.source = source;

    const [logs, total] = await Promise.all([
      CrawlLog.find(filter).sort({ startedAt: -1 }).skip(skip).limit(parseInt(limit)).lean(),
      CrawlLog.countDocuments(filter),
    ]);

    // Append live progress for running logs
    const logsWithProgress = logs.map(log => {
      if (log.status === 'running' && activeCrawls.has(log._id.toString())) {
        const active = activeCrawls.get(log._id.toString());
        return { ...log, liveLog: active.logOutput.slice(-5000) };
      }
      return log;
    });

    res.json({
      success: true,
      data: logsWithProgress,
      pagination: buildPaginationResponse(total, parseInt(page), parseInt(limit)),
    });
  })
);

// GET /api/admin/crawl-logs/latest - Get latest crawl log
router.get(
  '/crawl-logs/latest',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const log = await CrawlLog.findOne().sort({ startedAt: -1 }).lean();
    if (log && log.status === 'running' && activeCrawls.has(log._id.toString())) {
      const active = activeCrawls.get(log._id.toString());
      log.liveLog = active.logOutput.slice(-5000);
    }
    res.json({ success: true, data: log });
  })
);

// GET /api/admin/crawl-logs/active - Check if crawl is running + progress
router.get(
  '/crawl-logs/active',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const running = await CrawlLog.findOne({ status: 'running' }).lean();
    if (!running) {
      return res.json({ success: true, data: null, message: 'Không có crawl nào đang chạy' });
    }

    // Attach live log output
    const active = activeCrawls.get(running._id.toString());
    const liveLog = active ? active.logOutput.slice(-3000) : '';

    // Parse progress from live log
    const currentStory = liveLog.match(/📖 Processing:\s*(\S+)/)?.[1] || null;
    const currentStoryTitle = liveLog.match(/📚\s*(.+?)\s+by/)?.[1] || liveLog.match(/📚\s*(.+?)\s+—/)?.[1] || null;
    const storiesProcessed = (liveLog.match(/✅ Done:/g) || []).length;

    res.json({
      success: true,
      data: {
        ...running,
        currentStory,
        currentStoryTitle,
        storiesProcessed,
        liveLog,
      },
    });
  })
);

// GET /api/admin/crawl-logs/:id - Get crawl log detail
router.get(
  '/crawl-logs/:id',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const log = await CrawlLog.findById(req.params.id).lean();
    if (!log) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy log' });
    }
    // Append live log if running
    if (log.status === 'running' && activeCrawls.has(log._id.toString())) {
      const active = activeCrawls.get(log._id.toString());
      log.liveLog = active.logOutput;
    }
    res.json({ success: true, data: log });
  })
);

// POST /api/admin/crawl-trigger - Manually trigger a crawl
router.post(
  '/crawl-trigger',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { mode = 'update', source = 'mtruyenhay' } = req.body;

    // Check if a crawl is already running
    const running = await CrawlLog.findOne({ status: 'running' });
    if (running) {
      return res.status(409).json({
        success: false,
        message: 'Đang có crawl chạy. Vui lòng đợi hoàn tất hoặc dừng crawl hiện tại.',
        data: running,
      });
    }

    // Validate source
    const validSources = ['mtruyenhay', 'truyenfull'];
    if (!validSources.includes(source)) {
      return res.status(400).json({
        success: false,
        message: `Nguồn không hợp lệ. Chọn: ${validSources.join(', ')}`,
      });
    }

    // Create log entry
    const crawlLog = await CrawlLog.create({
      source,
      status: 'running',
      mode,
      triggeredBy: 'manual',
      startedAt: new Date(),
    });

    const crawlLogId = crawlLog._id.toString();

    // Build command based on source and mode
    let scriptPath, cmd, envExtra = {};

    if (source === 'truyenfull') {
      // Crawl from truyenfull — only stories without cover or content
      scriptPath = path.join(__dirname, '..', 'crawl-truyenfull.js');
      // If file doesn't exist yet, we'll handle it gracefully
      if (!fs.existsSync(scriptPath)) {
        await CrawlLog.findByIdAndUpdate(crawlLogId, {
          status: 'failed',
          completedAt: new Date(),
          durationSec: 0,
          errorCount: 1,
          errorDetails: ['Script crawl-truyenfull.js chưa tồn tại'],
          logText: 'Script crawl-truyenfull.js chưa tồn tại. Cần tạo script này trước.',
        });
        return res.status(400).json({
          success: false,
          message: 'Script crawl-truyenfull.js chưa tồn tại. Cần tạo script này trước.',
        });
      }
      cmd = `node "${scriptPath}"`;
      if (mode === 'fill-content') cmd += ' --fill-content';
    } else {
      // mtruyenhay — default scraper
      scriptPath = path.join(__dirname, '..', 'scraper-real.js');
      const flag = mode === 'full' ? '' : mode === 'fill-content' ? '--fill-content' : `--${mode}`;
      cmd = `node "${scriptPath}" ${flag}`;
    }

    const logFilePath = path.join(__dirname, '..', 'logs', `crawl-${crawlLogId}.log`);
    // Ensure logs directory exists
    fs.mkdirSync(path.dirname(logFilePath), { recursive: true });

    // Track active crawl
    const activeEntry = { process: null, logOutput: '' };
    activeCrawls.set(crawlLogId, activeEntry);

    const child = exec(cmd, {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, CRAWL_LOG_ID: crawlLogId, ...envExtra },
      timeout: 3600000, // 1 hour timeout
    });

    activeEntry.process = child;

    child.stdout.on('data', (data) => {
      activeEntry.logOutput += data.toString();
      try {
        fs.appendFileSync(logFilePath, data.toString());
      } catch (e) {}
      // Update DB periodically with current story
      const currentSlug = data.toString().match(/📖 Processing:\s*(\S+)/)?.[1];
      if (currentSlug) {
        CrawlLog.findByIdAndUpdate(crawlLogId, { currentStory: currentSlug }).catch(() => {});
      }
    });

    child.stderr.on('data', (data) => {
      activeEntry.logOutput += data.toString();
      try {
        fs.appendFileSync(logFilePath, data.toString());
      } catch (e) {}
    });

    child.on('close', async (code) => {
      try {
        const completedAt = new Date();
        const durationSec = Math.round((completedAt - crawlLog.startedAt) / 1000);
        const storiesProcessed = (activeEntry.logOutput.match(/📖 Processing:/g) || []).length;
        const storiesNew = (activeEntry.logOutput.match(/✅ Story saved:/g) || []).length;
        const chaptersSaved = (activeEntry.logOutput.match(/saved/g) || []).length;
        const errorCount = (activeEntry.logOutput.match(/❌/g) || []).length;

        await CrawlLog.findByIdAndUpdate(crawlLogId, {
          status: code === 0 ? 'completed' : 'failed',
          completedAt,
          durationSec,
          storiesProcessed,
          storiesNew,
          chaptersSaved,
          errorCount,
          logText: activeEntry.logOutput.slice(-50000),
        });
      } catch (e) {
        console.error('Error updating crawl log:', e.message);
      }
      // Clean up
      activeCrawls.delete(crawlLogId);
    });

    res.json({
      success: true,
      data: crawlLog,
      message: `Đã bắt đầu crawl từ ${source === 'truyenfull' ? 'Truyện Full' : 'mtruyenhay'}. Theo dõi tiến trình trong Crawl Logs.`,
    });
  })
);

// POST /api/admin/crawl-stop - Stop running crawl
router.post(
  '/crawl-stop',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const running = await CrawlLog.findOne({ status: 'running' });
    if (!running) {
      return res.status(404).json({
        success: false,
        message: 'Không có crawl nào đang chạy.',
      });
    }

    const crawlLogId = running._id.toString();
    const active = activeCrawls.get(crawlLogId);

    if (active?.process) {
      // Kill the process
      try {
        active.process.kill('SIGTERM');
        // Force kill after 5s if still running
        setTimeout(() => {
          try { active.process.kill('SIGKILL'); } catch (e) {}
        }, 5000);
      } catch (e) {}
    }

    // Update log
    const logText = active ? active.logOutput.slice(-50000) : '';
    const storiesProcessed = active ? (active.logOutput.match(/📖 Processing:/g) || []).length : 0;
    const errorCount = active ? (active.logOutput.match(/❌/g) || []).length : 0;

    await CrawlLog.findByIdAndUpdate(crawlLogId, {
      status: 'stopped',
      completedAt: new Date(),
      durationSec: Math.round((Date.now() - running.startedAt.getTime()) / 1000),
      storiesProcessed,
      errorCount: errorCount + 1,
      errorDetails: ['Stopped by admin'],
      logText: logText + '\n\n========== STOPPED BY ADMIN ==========\n',
    });

    activeCrawls.delete(crawlLogId);

    res.json({
      success: true,
      message: 'Đã dừng crawl.',
      data: { id: crawlLogId, status: 'stopped' },
    });
  })
);

// GET /api/admin/crawl-sources - Get crawl source info for stories
router.get(
  '/crawl-sources',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { page = 1, limit = 20, source } = req.query;
    const skip = (page - 1) * limit;

    const filter = {};
    if (source) filter['crawlSource'] = source;

    const stories = await Story.find(filter)
      .select('title slug author status chapterCount views crawlSource crawlUrl lastCrawledAt createdAt updatedAt')
      .sort({ lastCrawledAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await Story.countDocuments(filter);

    // Count by source
    const bySource = await Story.aggregate([
      { $group: { _id: '$crawlSource', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    res.json({
      success: true,
      data: { stories, bySource },
      pagination: buildPaginationResponse(total, parseInt(page), parseInt(limit)),
    });
  })
);

// GET /api/admin/crawl-stats - Quick crawl stats for dashboard
router.get(
  '/crawl-stats',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const [totalStories, storiesNoCover, storiesNoContent, bySource, runningCrawl] = await Promise.all([
      Story.countDocuments({}),
      Story.countDocuments({ $or: [{ coverImage: '' }, { coverImage: null }] }),
      Story.countDocuments({ chapters: { $size: 0 } }),
      Story.aggregate([{ $group: { _id: '$crawlSource', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      CrawlLog.findOne({ status: 'running' }).lean(),
    ]);

    let activeProgress = null;
    if (runningCrawl && activeCrawls.has(runningCrawl._id.toString())) {
      const active = activeCrawls.get(runningCrawl._id.toString());
      const currentStory = active.logOutput.match(/📖 Processing:\s*(\S+)/)?.[1] || null;
      const currentTitle = active.logOutput.match(/📚\s*(.+?)\s+by/)?.[1] || null;
      const storiesProcessed = (active.logOutput.match(/✅ Done:/g) || []).length;
      activeProgress = { currentStory, currentTitle, storiesProcessed, liveLog: active.logOutput.slice(-2000) };
    }

    res.json({
      success: true,
      data: {
        totalStories,
        storiesNoCover,
        storiesNoContent,
        bySource,
        runningCrawl: runningCrawl ? { ...runningCrawl, activeProgress } : null,
      },
    });
  })
);

// POST /api/admin/crawl-url - Crawl a specific URL (story or collection page)
router.post(
  '/crawl-url',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { url, maxChapters = 0 } = req.body;

    if (!url) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập URL' });
    }

    // Validate URL
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({ success: false, message: 'URL không hợp lệ' });
    }

    const hostname = parsedUrl.hostname.replace(/^www\./, '');
    if (!hostname.includes('truyenfull')) {
      return res.status(400).json({ success: false, message: 'Hiện chỉ hỗ trợ URL từ truyenfull.today' });
    }

    // Check if a crawl is already running
    const running = await CrawlLog.findOne({ status: 'running' });
    if (running) {
      return res.status(409).json({
        success: false,
        message: 'Đang có crawl chạy. Vui lòng đợi hoàn tất hoặc dừng crawl hiện tại.',
        data: running,
      });
    }

    // Create log entry
    const crawlLog = await CrawlLog.create({
      source: 'truyenfull',
      status: 'running',
      mode: 'url',
      triggeredBy: 'manual',
      startedAt: new Date(),
    });

    const crawlLogId = crawlLog._id.toString();

    // Build command
    const scriptPath = path.join(__dirname, '..', 'crawl-truyenfull.js');
    let cmd = `node "${scriptPath}" --url "${url}"`;
    if (maxChapters > 0) cmd += ` --max-chapters ${maxChapters}`;

    const logFilePath = path.join(__dirname, '..', 'logs', `crawl-${crawlLogId}.log`);
    fs.mkdirSync(path.dirname(logFilePath), { recursive: true });

    // Track active crawl
    const activeEntry = { process: null, logOutput: '' };
    activeCrawls.set(crawlLogId, activeEntry);

    const child = exec(cmd, {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, CRAWL_LOG_ID: crawlLogId },
      timeout: 3600000,
    });

    activeEntry.process = child;

    child.stdout.on('data', (data) => {
      activeEntry.logOutput += data.toString();
      try { fs.appendFileSync(logFilePath, data.toString()); } catch (e) {}
      const currentSlug = data.toString().match(/📖 Processing:\s*(\S+)/)?.[1];
      if (currentSlug) {
        CrawlLog.findByIdAndUpdate(crawlLogId, { currentStory: currentSlug }).catch(() => {});
      }
    });

    child.stderr.on('data', (data) => {
      activeEntry.logOutput += data.toString();
      try { fs.appendFileSync(logFilePath, data.toString()); } catch (e) {}
    });

    child.on('close', async (code) => {
      try {
        const completedAt = new Date();
        const durationSec = Math.round((completedAt - crawlLog.startedAt) / 1000);
        const storiesProcessed = (activeEntry.logOutput.match(/📖 Processing:/g) || []).length;
        const storiesNew = (activeEntry.logOutput.match(/✅ Story saved/g) || []).length;
        const errorCount = (activeEntry.logOutput.match(/❌/g) || []).length;

        await CrawlLog.findByIdAndUpdate(crawlLogId, {
          status: code === 0 ? 'completed' : 'failed',
          completedAt,
          durationSec,
          storiesProcessed,
          storiesNew,
          errorCount,
          logText: activeEntry.logOutput.slice(-50000),
        });
      } catch (e) {
        console.error('Error updating crawl log:', e.message);
      }
      activeCrawls.delete(crawlLogId);
    });

    res.json({
      success: true,
      data: crawlLog,
      message: 'Đã bắt đầu crawl URL. Theo dõi tiến trình trong Crawl Logs.',
    });
  })
);

// GET /api/admin/stories/search - Search stories by title/slug
router.get(
  '/stories/search',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { q, page = 1, limit = 20 } = req.query;
    if (!q) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập từ khóa tìm kiếm' });
    }
    const skip = (page - 1) * limit;

    const filter = {
      $or: [
        { title: { $regex: q, $options: 'i' } },
        { slug: { $regex: q, $options: 'i' } },
        { author: { $regex: q, $options: 'i' } },
      ],
    };

    const [stories, total] = await Promise.all([
      Story.find(filter)
        .select('title slug author status chapterCount views coverImage crawlSource crawlUrl lastCrawledAt createdAt')
        .sort({ title: 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Story.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: stories,
      pagination: buildPaginationResponse(total, parseInt(page), parseInt(limit)),
    });
  })
);

// GET /api/admin/stories - List all stories with pagination & filters
router.get(
  '/stories',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { page = 1, limit = 30, source, status, sort = 'title' } = req.query;
    const skip = (page - 1) * limit;

    const filter = {};
    if (source) filter.crawlSource = source;
    if (status) filter.status = status;

    const sortOptions = {
      title: { title: 1 },
      newest: { createdAt: -1 },
      chapters: { chapterCount: -1 },
      views: { views: -1 },
    };

    const [stories, total] = await Promise.all([
      Story.find(filter)
        .select('title slug author status chapterCount views coverImage crawlSource crawlUrl lastCrawledAt createdAt')
        .sort(sortOptions[sort] || { title: 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Story.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: stories,
      pagination: buildPaginationResponse(total, parseInt(page), parseInt(limit)),
    });
  })
);

// GET /api/admin/users - List all users
router.get(
  '/users',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { page = 1, limit = 20, search, role } = req.query;
    const skip = (page - 1) * limit;

    const filter = {};
    if (role) filter.role = role;
    if (search) {
      filter.$or = [
        { username: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { displayName: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      User.countDocuments(filter),
    ]);

    // Get follow counts and reading stats for each user
    const Follow = require('../models/Follow');
    const ReadingHistory = require('../models/ReadingHistory');

    const userIds = users.map(u => u._id);
    const followCounts = await Follow.aggregate([
      { $match: { userId: { $in: userIds } } },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);
    const historyCounts = await ReadingHistory.aggregate([
      { $match: { userId: { $in: userIds } } },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);

    const followMap = {};
    followCounts.forEach(f => { followMap[f._id.toString()] = f.count; });
    const historyMap = {};
    historyCounts.forEach(h => { historyMap[h._id.toString()] = h.count; });

    const usersWithStats = users.map(u => ({
      ...u,
      followCount: followMap[u._id.toString()] || 0,
      historyCount: historyMap[u._id.toString()] || 0,
    }));

    res.json({
      success: true,
      data: usersWithStats,
      pagination: buildPaginationResponse(total, parseInt(page), parseInt(limit)),
    });
  })
);

// PATCH /api/admin/users/:id/role - Change user role
router.patch(
  '/users/:id/role',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role không hợp lệ' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy user' });
    }
    res.json({ success: true, data: user });
  })
);

// DELETE /api/admin/users/:id - Delete user
router.delete(
  '/users/:id',
  auth,
  admin,
  catchAsync(async (req, res) => {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Không thể xóa chính mình' });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy user' });
    }
    // Clean up user data
    const Follow = require('../models/Follow');
    const ReadingHistory = require('../models/ReadingHistory');
    await Promise.all([
      Follow.deleteMany({ userId: user._id }),
      ReadingHistory.deleteMany({ userId: user._id }),
    ]);
    res.json({ success: true, message: 'Đã xóa user' });
  })
);

module.exports = router;