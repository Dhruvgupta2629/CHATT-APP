const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_KEY || process.env.JWt_KEY;

module.exports.isloggedin = function isLoggedIn(req, res, next) {
    const token = req.cookies.token;

    if (!token) {
        return res.redirect('/login');
    }

    try {
        if (!JWT_SECRET) {
            throw new Error('JWT secret is missing');
        }

        const data = jwt.verify(token, JWT_SECRET);
        req.user = data;
        next();
    } catch (error) {
        res.clearCookie('token');
        return res.redirect('/login');
    }
};
