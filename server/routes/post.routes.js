const express = require('express');
const router = express.Router();
const { createPost, getPosts, likePost } = require('../controllers/post.controller');
const { protect } = require('../middleware/auth.middleware');

// Apply 'protect' middleware to all post routes
router.use(protect);

router.route('/').get(getPosts).post(createPost);
router.route('/:id/like').put(likePost);

module.exports = router;