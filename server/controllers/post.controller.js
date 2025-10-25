const Post = require('../models/post.model');

// @desc    Create a new post
// @route   POST /api/posts
// @access  Private
const createPost = async (req, res) => {
  try {
    const { text, image } = req.body;
    if (!text) {
      return res.status(400).json({ message: 'Post text is required' });
    }

    const newPost = new Post({
      user: req.user._id,
      text,
      image,
    });

    const createdPost = await newPost.save();
    // Populate user info before sending back
    await createdPost.populate('user', 'name');
    res.status(201).json(createdPost);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get all posts (the community feed)
// @route   GET /api/posts
// @access  Private
const getPosts = async (req, res) => {
  try {
    const posts = await Post.find({})
      .populate('user', 'name') // Get the name of the user who posted
      .sort({ createdAt: -1 }); // Show newest posts first
    res.json(posts);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Like or unlike a post
// @route   PUT /api/posts/:id/like
// @access  Private
const likePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if the post has already been liked by this user
    const isLiked = post.likes.some(like => like.equals(req.user._id));

    if (isLiked) {
      // If already liked, remove the like (unlike)
      post.likes = post.likes.filter(like => !like.equals(req.user._id));
    } else {
      // If not liked, add the like
      post.likes.push(req.user._id);
    }

    await post.save();
    res.json(post.likes); // Send back the updated likes array
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

module.exports = {
  createPost,
  getPosts,
  likePost,
};