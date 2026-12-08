const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatar: { type: String, default: '' },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

userSchema.index({ name: 1 });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    username: this.username,
    avatar: this.avatar,
    lastSeen: this.lastSeen,
  };
};

userSchema.methods.toSelf = function toSelf() {
  return { ...this.toPublic(), email: this.email, createdAt: this.createdAt };
};

module.exports = mongoose.model('User', userSchema);
