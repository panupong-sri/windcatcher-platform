import os
from dotenv import load_dotenv
load_dotenv()
from app import create_app

# Vercel sets VERCEL=1, so the hosted API never runs in debug mode.
DEFAULT_ENV = 'production' if os.environ.get('VERCEL') else 'development'
app = create_app(os.environ.get('FLASK_ENV', DEFAULT_ENV))


def main():
    port = int(os.environ.get('PORT', 8082))
    print(f'\n  WindCatcher API ->  http://localhost:{port}\n')
    app.run(debug=app.config['DEBUG'], port=port, host='127.0.0.1')


if __name__ == '__main__':
    main()
